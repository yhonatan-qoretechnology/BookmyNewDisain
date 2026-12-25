/* ============================================================
   Esqueleto del control del Asistente Bookmy (superadmin): las
   tarjetas de uso, la configuración (interruptores y formulario a
   dos columnas), «Uso por negocio» y la tabla de conversaciones,
   con las mismas clases que ControlAsistente. Sin hooks ni
   "use client": lo usan loading.tsx (con el superadmin) y
   ControlAsistente mientras llega la configuración. El del negocio
   es EsqueletoNegocio.
============================================================ */
import { SkeletonPage, SkPanel, SkSwitchRows, SkForm, SkToolbar, SkTable } from "@/components/ui/Skeleton";
import EsqueletoUso from "./control/EsqueletoUso";
import styles from "./asistente-bookmy.module.css";

/* Entre bloque y bloque, el hueco lo pone SkeletonPage (20 px, como el
   margen de .seccion en la página): los paneles de aquí no llevan .seccion. */
export default function Esqueleto() {
  return (
    <SkeletonPage>
      <EsqueletoUso />
      <SkPanel>
        <div className={styles.interruptores}>
          <SkSwitchRows rows={1} />
          <SkSwitchRows rows={1} />
        </div>
        <div className={styles.configRejilla}>
          <SkForm fields={4} />
          <SkForm fields={3} />
        </div>
      </SkPanel>
      <SkPanel>
        <SkToolbar filters={1} />
        <SkTable cols={6} rows={4} person={-1} />
      </SkPanel>
      <SkPanel>
        <SkToolbar filters={2} />
        <SkTable cols={6} rows={5} person={-1} />
      </SkPanel>
    </SkeletonPage>
  );
}
