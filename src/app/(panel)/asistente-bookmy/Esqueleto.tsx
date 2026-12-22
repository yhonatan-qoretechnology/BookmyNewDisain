/* ============================================================
   Esqueleto del control del Asistente Bookmy (superadmin): cifras,
   configuración + chat y la tabla de conversaciones, con la misma
   rejilla que ControlAsistente. Sin hooks ni "use client": lo usan
   loading.tsx (con el superadmin) y ControlAsistente mientras llega
   la configuración. El del negocio es EsqueletoNegocio.
============================================================ */
import { SkeletonPage, SkPanel, SkStatGrid, SkSwitchRows, SkForm, SkToolbar, SkTable, Bone } from "@/components/ui/Skeleton";
import styles from "./asistente-bookmy.module.css";

export default function Esqueleto() {
  return (
    <SkeletonPage>
      <SkStatGrid count={4} />
      <div className={styles.rejilla}>
        <SkPanel>
          <SkSwitchRows rows={1} />
          <SkForm fields={4} />
        </SkPanel>
        <SkPanel>
          <Bone h={420} style={{ borderRadius: "var(--radius-card)" }} />
        </SkPanel>
      </div>
      <SkPanel style={{ marginTop: 20 }}>
        <SkToolbar filters={1} />
        <SkTable cols={5} rows={5} person={0} />
      </SkPanel>
    </SkeletonPage>
  );
}
