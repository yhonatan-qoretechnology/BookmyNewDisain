/* ============================================================
   Esqueleto de las tarjetas de uso (UsoDelAsistente): las dos
   tarjetas con sus cinco filas y la barra de hoy, con las mismas
   clases, para que al llegar las cifras no se mueva nada. Sin
   hooks ni "use client": lo usa también Esqueleto.tsx.
============================================================ */
import { Bone, SkPanel } from "@/components/ui/Skeleton";
import styles from "../asistente-bookmy.module.css";

export default function EsqueletoUso() {
  return (
    <div className={styles.uso}>
      <div className={styles.usoRejilla}>
        {[0, 1].map((i) => (
          <SkPanel key={i} head={false}>
            <div className={styles.usoCabecera}>
              <Bone w={44} h={44} style={{ borderRadius: "var(--radius-icon)", flex: "none" }} />
              <div className={styles.usoCabeceraTexto}>
                <Bone w={170} h={18} />
                <Bone w={100} h={12} />
              </div>
            </div>
            <div className={styles.cifrasUso}>
              {[0, 1, 2, 3, 4].map((j) => (
                <div key={j} className={styles.cifra}>
                  <Bone w={130} h={12} />
                  <Bone w={64} h={22} />
                  <Bone w="55%" h={10} className={styles.cifraDetalle} />
                </div>
              ))}
            </div>
          </SkPanel>
        ))}
      </div>
      <div className={styles.hoy}>
        <div className={styles.hoyTexto}>
          <Bone w={200} h={12} />
          <Bone w={140} h={18} />
        </div>
        <Bone h={8} shape="pill" />
      </div>
    </div>
  );
}
