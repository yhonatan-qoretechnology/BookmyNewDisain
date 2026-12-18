"use client";
/* ============================================================
   UsoPlanPro — «cuánto llevas de tu Pro»
   ------------------------------------------------------------
   Barra de consumo al estilo de los indicadores de uso: días
   usados del periodo Pro en curso, días que quedan, y las fechas
   de inicio y fin. Solo el dueño (la membresía es suya).
   · Periodo con inicio conocido (pagado o prueba) → barra.
   · Sin inicio conocido (meses regalados) → solo los días que quedan.
   · Pro contratado a mano por Bookmy → sin fecha de fin.
============================================================ */
import { MembresiaApi } from "@/api/modules";
import type { ApiMembresiaMia } from "@/api/types";
import { useData } from "@/hooks/useData";
import { useSession } from "@/context/SessionContext";
import { useI18n } from "@/i18n";
import Icon from "@/components/ui/Icon";
import styles from "./UsoPlanPro.module.css";

const DIA = 86_400_000;

export default function UsoPlanPro() {
  const { session } = useSession();
  const { t, locale } = useI18n();
  const esDueno = session?.role === "owner";
  const { data } = useData(
    () => (esDueno ? MembresiaApi.mia().catch(() => null) : Promise.resolve(null)),
    [esDueno, session?.negocioId],
    null as ApiMembresiaMia | null
  );
  if (!esDueno || !data) return null;

  const fecha = (iso: string) => new Date(iso).toLocaleDateString(locale === "en" ? "en-GB" : "es-ES", { day: "numeric", month: "short", year: "numeric" });

  if (data.contratadoManual) {
    return (
      <section className={styles.caja} aria-label={t("periodoPro.titulo")}>
        <div className={styles.cabecera}>
          <span className={styles.titulo}><Icon name="star" /> {t("periodoPro.titulo")}</span>
          <b className={styles.cifra}>{t("periodoPro.sinFin")}</b>
        </div>
        <p className={styles.nota}>{t("membresia.manual")}</p>
      </section>
    );
  }

  if (!data.proHasta || data.diasRestantes == null || data.diasRestantes < 0) return null;

  const fin = new Date(data.proHasta).getTime();
  const ini = data.proDesde ? new Date(data.proDesde).getTime() : null;
  const total = ini != null ? Math.max(1, Math.round((fin - ini) / DIA)) : null;
  const restantes = Math.max(0, data.diasRestantes);
  const usados = total != null ? Math.min(total, Math.max(0, total - restantes)) : null;
  const pct = total != null && usados != null ? Math.round((usados / total) * 100) : null;
  /* Color según lo que queda: verde, ámbar en la última semana, rojo en los 3 últimos días */
  const nivel = restantes <= 3 ? styles.critico : restantes <= 7 ? styles.aviso : "";

  return (
    <section className={styles.caja} aria-label={t("periodoPro.titulo")}>
      <div className={styles.cabecera}>
        <span className={styles.titulo}><Icon name="star" /> {t("periodoPro.titulo")}</span>
        <b className={styles.cifra}>
          {restantes === 1 ? t("periodoPro.quedaUno") : t("periodoPro.quedan", { n: restantes })}
        </b>
      </div>

      {pct != null && usados != null && total != null ? (
        <>
          <div
            className={styles.barra}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={usados}
            aria-valuetext={t("periodoPro.usadosDe", { usados, total })}
          >
            <span className={`${styles.relleno} ${nivel}`} style={{ width: `${pct}%` }} />
          </div>
          <div className={styles.pie}>
            <span>{t("periodoPro.usadosDe", { usados, total })} · {pct}%</span>
            <span>{fecha(data.proDesde!)} → {fecha(data.proHasta)}</span>
          </div>
        </>
      ) : (
        <p className={styles.nota}>{t("periodoPro.hasta", { fecha: fecha(data.proHasta) })}</p>
      )}
    </section>
  );
}
