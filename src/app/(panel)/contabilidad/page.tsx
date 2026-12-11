"use client";
/* ============================================================
   Contabilidad — portada del módulo (Bookmy Platino)
   ------------------------------------------------------------
   El módulo se abre por secciones. Aquí se ven todas: las que ya
   funcionan llevan a su pantalla; las que vienen se enseñan como
   «Próximamente», sin enlace, para que nadie pulse algo que no
   hace nada.
============================================================ */
import Link from "next/link";
import { ROUTES } from "@/constants";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import Icon, { type IconName } from "@/components/ui/Icon";
import styles from "@/components/contabilidad/contabilidad.module.css";

/** `href` solo en las secciones que ya existen. La clave es la del diccionario. */
const SECCIONES: readonly { clave: string; icono: IconName; href?: string }[] = [
  { clave: "documentos", icono: "fileText", href: ROUTES.contabilidadDocumentos },
  { clave: "ia", icono: "barChart" },
  { clave: "asistente", icono: "bot" },
  { clave: "multiempresa", icono: "building" },
  { clave: "portalClientes", icono: "users" },
  { clave: "portalProveedores", icono: "box" },
  { clave: "bancos", icono: "wallet" },
  { clave: "api", icono: "key" },
];

export default function ContabilidadPage() {
  const { t } = useI18n();

  return (
    <Panel>
      <PanelHead title={t("contabilidad.hubTitle")} sub={t("contabilidad.hubSub")} />

      <div className={styles.secciones}>
        {SECCIONES.map(({ clave, icono, href }) => {
          const cuerpo = (
            <>
              <div className={styles.seccionCabecera}>
                <span className={styles.seccionIcono} aria-hidden><Icon name={icono} /></span>
                {!href && <span className={styles.pronto}>{t("contabilidad.proximamente")}</span>}
              </div>
              <h3>{t(`contabilidad.secciones.${clave}.titulo`)}</h3>
              <p>{t(`contabilidad.secciones.${clave}.texto`)}</p>
              {href && (
                <span className={styles.seccionPie}>
                  {t("contabilidad.abrir")} <Icon name="chevron" />
                </span>
              )}
            </>
          );
          return href ? (
            <Link key={clave} href={href} className={styles.seccion}>{cuerpo}</Link>
          ) : (
            <div key={clave} className={`${styles.seccion} ${styles.seccionPendiente}`}>{cuerpo}</div>
          );
        })}
      </div>
    </Panel>
  );
}
