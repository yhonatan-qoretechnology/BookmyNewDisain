"use client";
/* ============================================================
   Asistente Bookmy (control) — el uso de la IA
   ------------------------------------------------------------
   Dos tarjetas lado a lado, con las mismas filas para poder
   compararlas: la app de clientes y el panel de los negocios
   (conversaciones, mensajes de hoy frente a su tope, reservas,
   tokens y gasto ESTIMADO en dólares). Debajo, los mensajes de
   hoy de toda la plataforma frente a su tope diario, que suma
   la app y el panel. Las cifras salen de uso.ts.
============================================================ */
import { useMemo } from "react";
import type { ApiResumenAsistente } from "@/api/types";
import { useI18n } from "@/i18n";
import Panel from "@/components/ui/Panel";
import Icon from "@/components/ui/Icon";
import { AvisoFallo, Sub } from "./Avisos";
import EsqueletoUso from "./EsqueletoUso";
import { cifrasDeUso, formatoUsd, textoGasto, type CifrasCanal, type CifrasHoy } from "./uso";
import styles from "../asistente-bookmy.module.css";

interface FilaCifra {
  clave: string;
  icono: string;
  etiqueta: string;
  valor: string;
  detalle: string | null;
}

function TarjetaUso({
  titulo,
  icono,
  tono,
  periodo,
  filas,
  sinDatos,
}: {
  titulo: string;
  icono: string;
  tono: "app" | "negocio";
  periodo: string;
  /** null: el servidor no manda estas cifras */
  filas: FilaCifra[] | null;
  sinDatos: string;
}) {
  return (
    <Panel className={styles.tarjetaUso}>
      <div className={styles.usoCabecera}>
        <span className={`squircle ${styles.usoIcono} ${tono === "app" ? styles.usoIconoApp : styles.usoIconoNegocio}`} aria-hidden>
          <Icon name={icono} />
        </span>
        <div className={styles.usoCabeceraTexto}>
          <h2 className={styles.usoTitulo}>{titulo}</h2>
          <Sub>{periodo}</Sub>
        </div>
      </div>
      {filas ? (
        <dl className={styles.cifrasUso}>
          {filas.map((f) => (
            <div key={f.clave} className={styles.cifra}>
              <dt>
                <Icon name={f.icono} aria-hidden />
                {f.etiqueta}
              </dt>
              <dd className={styles.cifraValor}>{f.valor}</dd>
              {f.detalle && <dd className={styles.cifraDetalle}>{f.detalle}</dd>}
            </div>
          ))}
        </dl>
      ) : (
        <p className={styles.usoSinDatos}>{sinDatos}</p>
      )}
    </Panel>
  );
}

/** Mensajes de hoy en toda la plataforma frente a topeDiario. La barra
    es adorno: lo que dice va también en texto (y en color y palabras
    cuando se acerca al tope o llega). */
function BarraHoy({ hoy, app, negocio }: { hoy: CifrasHoy; app: number; negocio: number | null }) {
  const { t, locale } = useI18n();
  const numero = useMemo(() => new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES"), [locale]);
  const nivel = hoy.nivel === "lleno" ? styles.hoyLleno : hoy.nivel === "alto" ? styles.hoyAlto : "";
  return (
    <div className={`${styles.hoy} ${nivel}`}>
      <div className={styles.hoyTexto}>
        <span className={styles.hoyTitulo}>
          <Icon name="clock" aria-hidden />
          {t("asistente.hoyPlataforma")}
        </span>
        <span className={styles.hoyCifra}>
          <b>{numero.format(hoy.mensajes)}</b> {t("asistente.deTope", { n: numero.format(hoy.tope) })}
        </span>
        {(negocio !== null || hoy.nivel !== "normal") && (
          <span className={styles.hoyDetalle}>
            {negocio !== null && t("asistente.hoyReparto", { a: numero.format(app), p: numero.format(negocio) })}
            {negocio !== null && hoy.nivel !== "normal" && " · "}
            {hoy.nivel !== "normal" && <b>{t(hoy.nivel === "lleno" ? "asistente.hoyLleno" : "asistente.hoyAlto")}</b>}
          </span>
        )}
      </div>
      <div className={styles.hoyBarra} aria-hidden>
        <span style={{ width: `${hoy.ancho}%` }} />
      </div>
    </div>
  );
}

export default function UsoDelAsistente({
  resumen,
  error,
  onReintentar,
  topeUsuarioDia,
  topeNegocioDia,
}: {
  resumen: ApiResumenAsistente | null;
  error: string | null;
  onReintentar: () => void;
  /** De la configuración: los topes de cada lado */
  topeUsuarioDia: number;
  topeNegocioDia: number | null;
}) {
  const { t, locale } = useI18n();
  const numero = useMemo(() => new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES"), [locale]);
  const usd = useMemo(() => formatoUsd(locale), [locale]);
  /** Singular y plural: la clave `${clave}Uno` es la forma de 1. */
  const cuenta = (n: number, clave: string) => t(n === 1 ? `${clave}Uno` : clave, { n: numero.format(n) });

  if (!resumen) {
    return error ? <AvisoFallo texto={t("asistente.falloResumen")} onReintentar={onReintentar} /> : <EsqueletoUso />;
  }

  const { app, negocio, hoy } = cifrasDeUso(resumen);
  const periodo = cuenta(resumen.periodoDias, "asistente.periodo");

  /* Las filas que comparten las dos tarjetas: tokens y gasto */
  const tokens = (c: CifrasCanal): FilaCifra => ({
    clave: "tokens",
    icono: "bot",
    etiqueta: t("asistente.tokens"),
    valor: numero.format(c.tokensEntrada + c.tokensSalida),
    detalle: [
      t("asistente.tokensDetalle", { e: numero.format(c.tokensEntrada), s: numero.format(c.tokensSalida) }),
      c.errores ? cuenta(c.errores, "asistente.errores") : "",
    ]
      .filter(Boolean)
      .join(" · "),
  });
  const gasto = (c: CifrasCanal): FilaCifra => {
    const texto = textoGasto(c.gasto, usd, t);
    return {
      clave: "gasto",
      icono: "dollar",
      etiqueta: t("asistente.gasto"),
      valor: texto ?? t("asistente.sinEstimacion"),
      detalle: texto ? t("asistente.gastoAyuda") : t("asistente.sinEstimacionAyuda"),
    };
  };

  const filasApp: FilaCifra[] = [
    {
      clave: "conversaciones",
      icono: "chat",
      etiqueta: t("asistente.conversaciones"),
      valor: numero.format(app.conversaciones),
      detalle: cuenta(app.usuarios, "asistente.usuarios"),
    },
    {
      clave: "hoy",
      icono: "message",
      etiqueta: t("asistente.mensajesHoy"),
      valor: numero.format(app.mensajesHoy),
      detalle: t("asistente.topePorUsuario", { n: numero.format(topeUsuarioDia) }),
    },
    {
      clave: "reservas",
      icono: "calendar-check",
      etiqueta: t("asistente.reservas"),
      valor: numero.format(app.reservas),
      detalle: `${t("asistente.conversion", { n: numero.format(app.conversion) })} · ${cuenta(app.extras, "asistente.extras")}`,
    },
    tokens(app),
    gasto(app),
  ];

  const filasNegocio: FilaCifra[] | null = negocio && [
    {
      clave: "conversaciones",
      icono: "chat",
      etiqueta: t("asistente.conversaciones"),
      valor: numero.format(negocio.conversaciones),
      detalle: `${cuenta(negocio.usuarios, "asistente.usuarios")} · ${cuenta(negocio.negocios, "asistente.nNegocios")}`,
    },
    {
      clave: "hoy",
      icono: "message",
      etiqueta: t("asistente.mensajesHoy"),
      valor: numero.format(negocio.mensajesHoy),
      detalle: topeNegocioDia === null ? null : t("asistente.topePorNegocio", { n: numero.format(topeNegocioDia) }),
    },
    {
      clave: "reservas",
      icono: "calendar-check",
      etiqueta: t("asistente.reservas"),
      valor: numero.format(negocio.reservas),
      detalle: [
        cuenta(negocio.cancelaciones, "asistente.nCancelaciones"),
        cuenta(negocio.cambios, "asistente.nCambios"),
        cuenta(negocio.altas, "asistente.nAltas"),
      ].join(" · "),
    },
    tokens(negocio),
    gasto(negocio),
  ];

  return (
    <div className={styles.uso}>
      {error && <AvisoFallo texto={t("asistente.falloResumen")} onReintentar={onReintentar} />}
      <div className={styles.usoRejilla}>
        <TarjetaUso
          titulo={t("asistente.usoApp")}
          icono="phone"
          tono="app"
          periodo={periodo}
          filas={filasApp}
          sinDatos=""
        />
        <TarjetaUso
          titulo={t("asistente.usoNegocio")}
          icono="building"
          tono="negocio"
          periodo={periodo}
          filas={filasNegocio}
          sinDatos={t("asistente.usoNegocioSinDatos")}
        />
      </div>
      <BarraHoy hoy={hoy} app={app.mensajesHoy} negocio={negocio ? negocio.mensajesHoy : null} />
    </div>
  );
}
