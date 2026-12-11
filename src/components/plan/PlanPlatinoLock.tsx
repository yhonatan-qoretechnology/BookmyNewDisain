"use client";
/* ============================================================
   Pantalla de Contabilidad cuando el negocio no tiene Bookmy
   Platino. Hermana de PlanProLock (comparte su hoja de estilos):
   en vez de un error, enseña qué incluye y cómo pedirlo.

   Platino no tiene prueba ni pago online todavía: lo activa el
   equipo de Bookmy, así que el único camino es escribir a ventas.
============================================================ */
import { useRouter } from "next/navigation";
import { ROUTES } from "@/constants";
import { useSession } from "@/context/SessionContext";
import { useI18n } from "@/i18n";
import Icon from "@/components/ui/Icon";
import styles from "./PlanProLock.module.css";

/** Las ocho secciones del módulo, en el orden en el que se venden. */
const VENTAJAS = ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8"] as const;

export default function PlanPlatinoLock() {
  const { t } = useI18n();
  const { session } = useSession();
  const router = useRouter();
  /* La contabilidad es del negocio entero: a un administrador de sede no
     se le ofrece contratarla, se le dice quién la lleva. */
  const esDueno = session?.role === "owner";

  return (
    <div className={styles.wrap}>
      <div className={styles.card}>
        <div className={styles.copy}>
          <span className={styles.badge}>
            <Icon name="crown" /> {t("platino.badge")}
          </span>

          <h1 className={styles.title}>{t("platino.lockTitle")}</h1>
          <p className={styles.lead}>{t(esDueno ? "platino.lockLead" : "platino.lockLeadSede")}</p>

          <ul className={styles.ventajas}>
            {VENTAJAS.map((clave) => (
              <li key={clave}>
                <span className={styles.check} aria-hidden>
                  <Icon name="check" />
                </span>
                {t(`platino.${clave}`)}
              </li>
            ))}
          </ul>

          <div className={styles.acciones}>
            {esDueno && (
              <a
                className={styles.cta}
                href="https://wa.me/34651026700?text=Hola%2C%20quiero%20Bookmy%20Platino"
                target="_blank"
                rel="noopener"
              >
                <Icon name="message" /> {t("plan.salesCta")}
              </a>
            )}
            <button type="button" className={styles.secundario} onClick={() => router.push(ROUTES.dashboard)}>
              {t("plan.backCta")}
            </button>
          </div>
        </div>

        <div className={styles.visual} aria-hidden>
          <div className={styles.visualIcon}>
            <Icon name="chart" />
          </div>
          <div className={styles.visualShot}>
            <img src="/web/img/dashboard-b.png" alt="" loading="lazy" decoding="async" />
            <span className={styles.visualLock}>
              <Icon name="shield" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
