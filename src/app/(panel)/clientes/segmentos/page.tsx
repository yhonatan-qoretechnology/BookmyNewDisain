"use client";
/* ============================================================
   Segmentos — Clientes → Segmentos
   ------------------------------------------------------------
   Los filtros guardados de clientes (los mismos de Campañas):
   «Clientes que cumplen años este mes», «Sin visita en 60 días»…
   Desde aquí se crean, se ven y se lanza una campaña con uno; la
   campaña se abre en Campañas con el segmento ya elegido.
   El superadmin elige primero la empresa.
============================================================ */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/constants";
import { FiltroFacturasController } from "@/controllers/FacturacionControllers";
import { useData } from "@/hooks/useData";
import { useSession } from "@/context/SessionContext";
import { useI18n } from "@/i18n";
import Panel from "@/components/ui/Panel";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import FiltrosClientes from "@/components/marketing/FiltrosClientes";
import styles from "../prospectos/prospectos.module.css";

export default function SegmentosPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { session } = useSession();
  const esSuper = session?.role === "superadmin";
  const [empresaId, setEmpresaId] = useState("");
  const { data: empresasOpt } = useData(() => (esSuper ? FiltroFacturasController.empresas(session) : Promise.resolve([])), [session?.id, esSuper], []);

  return (
    <div className={styles.pagina}>
      {esSuper && (
        <div className={styles.barraSup}>
          <label className={styles.select}>
            <Icon name="building" width={15} height={15} />
            <select value={empresaId} onChange={(e) => setEmpresaId(e.target.value)} aria-label={t("facturacion.filterEmpresa")}>
              <option value="">{t("facturacion.filterEmpresa")}</option>
              {empresasOpt.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </select>
            <Icon name="chevron" width={13} height={13} />
          </label>
        </div>
      )}
      {esSuper && !empresaId ? (
        <Panel><EmptyState icon="building" title={t("marketing.eligeEmpresa")} message={t("marketing.eligeEmpresaMsg")} /></Panel>
      ) : (
        <FiltrosClientes
          key={empresaId || "propia"}
          empresaId={empresaId ? Number(empresaId) : undefined}
          onNuevaCampana={(id) => router.push(`${ROUTES.automatizaciones}?filtro=${id}`)}
        />
      )}
    </div>
  );
}
