"use client";
/* ============================================================
   Asistente Bookmy (control) — piezas que comparten los paneles
============================================================ */
import { useI18n } from "@/i18n";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import styles from "../asistente-bookmy.module.css";

/** Una parte de la página no cargó: se dice en su sitio y se puede reintentar. */
export function AvisoFallo({ texto, onReintentar }: { texto: string; onReintentar: () => void }) {
  const { t } = useI18n();
  return (
    <div className={styles.avisoFallo} role="alert">
      <span>
        <Icon name="circle-x" aria-hidden />
        {texto}
      </span>
      <Button size="sm" variant="ghost" className={styles.botonSuave} onClick={onReintentar}>
        <Icon name="refresh" /> {t("asistente.reintentar")}
      </Button>
    </div>
  );
}

/** Subtítulo de PanelHead con el color de marca legible (el suyo,
    --teal-600, se queda en 3.45:1 sobre blanco). */
export const Sub = ({ children }: { children: React.ReactNode }) => <span className={styles.sub}>{children}</span>;
