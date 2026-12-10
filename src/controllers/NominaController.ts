/* ============================================================
   NominaController — Personal → Nómina
   ------------------------------------------------------------
   Habla con /nomina del backend. El cálculo (descuentos por país,
   auxilio de transporte, prima, pagas extra) lo hace el servidor;
   aquí solo se piden, se procesan y se marcan los pagos.
============================================================ */
import { http } from "@/api/http";
import { EP } from "@/api/endpoints";
import type { ApiConceptoNomina, ApiNominaConfig, ApiNominaEmpleado, ApiNominaHistorico, ApiNominaMes } from "@/api/types";

export interface FiltrosNomina {
  empresaId?: string;
  sedeId?: string;
}

const qs = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};

export type ConfigNomina = Partial<Pick<ApiNominaEmpleado,
  "salarioBase" | "comisionPct" | "departamento" | "cargo" | "metodoPagoNomina" | "pagasAnuales" | "retencionIrpf" | "tipoContrato">>;

export const NominaController = {
  mes(periodo: string, f: FiltrosNomina = {}) {
    return http.get<ApiNominaMes>(EP.nomina + qs({ periodo, ...f }));
  },
  historico(hasta: string, meses = 6, f: FiltrosNomina = {}) {
    return http.get<ApiNominaHistorico[]>(EP.nominaHistorico + qs({ hasta, meses, ...f }));
  },
  procesar(periodo: string, f: FiltrosNomina = {}, profesionalIds?: number[]) {
    return http.post<ApiNominaMes>(EP.nominaProcesar, {
      periodo,
      empresaId: f.empresaId ? Number(f.empresaId) : undefined,
      sedeId: f.sedeId ? Number(f.sedeId) : undefined,
      profesionalIds,
    });
  },
  pagar(ids: number[], fechaPago?: string) {
    return http.post<{ actualizados: number }>(EP.nominaPagar, { ids, fechaPago });
  },
  estado(id: number, estado: "PENDIENTE" | "PAGADO" | "FALLIDO") {
    return http.patch(EP.nominaEstado(id), { estado });
  },
  borrar(id: number) {
    return http.delete(EP.nominaPago(id));
  },
  configurar(profesionalId: number, datos: ConfigNomina) {
    return http.patch(EP.nominaEmpleado(profesionalId), datos);
  },
  /** Porcentajes y conceptos propios de la empresa */
  verConfig(empresaId?: string) {
    return http.get<ApiNominaConfig>(EP.nominaConfig + qs({ empresaId }));
  },
  guardarConfig(datos: { [clave: string]: number | boolean | undefined | ApiConceptoNomina[] }, empresaId?: string) {
    return http.put<ApiNominaConfig>(EP.nominaConfig, { ...datos, ...(empresaId && { empresaId: Number(empresaId) }) });
  },
  /** Sube el comprobante (foto o PDF) y, si se pide, marca el pago como pagado */
  subirComprobante(id: number, archivo: File, marcarPagado: boolean, fechaPago?: string) {
    const form = new FormData();
    form.append("comprobante", archivo, archivo.name);
    form.append("marcarPagado", String(marcarPagado));
    if (fechaPago) form.append("fechaPago", fechaPago);
    return http.postForm(EP.nominaComprobante(id), form);
  },
};
