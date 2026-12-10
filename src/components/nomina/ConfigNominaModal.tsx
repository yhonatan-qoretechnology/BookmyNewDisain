"use client";
/* ============================================================
   ConfigNominaModal — porcentajes y conceptos de nómina de la empresa
   ------------------------------------------------------------
   Cada empresa ajusta los descuentos de su país (Colombia: salud,
   pensión, FSP, SMMLV, auxilio y prima; España: Seguridad Social)
   y añade conceptos propios: un descuento o un pago, en % del
   salario o como valor fijo. «Procesar nómina» los aplica solo.
   Lo que no se cambia usa el valor oficial (se ve como guía).
============================================================ */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { ApiConceptoNomina, ApiNominaConfig } from "@/api/types";
import { NominaController } from "@/controllers/NominaController";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Modal, { ModalActions } from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import styles from "./nominaModales.module.css";

type Campo = { clave: string; etiqueta: string; tipo: "pct" | "monto" };
const CAMPOS: Record<string, Campo[]> = {
  CO: [
    { clave: "salud", etiqueta: "cfgSalud", tipo: "pct" },
    { clave: "pension", etiqueta: "cfgPension", tipo: "pct" },
    { clave: "fsp", etiqueta: "cfgFsp", tipo: "pct" },
    { clave: "smmlv", etiqueta: "cfgSmmlv", tipo: "monto" },
    { clave: "auxilioTransporte", etiqueta: "cfgAuxilio", tipo: "monto" },
  ],
  ES: [
    { clave: "contingenciasComunes", etiqueta: "cfgCc", tipo: "pct" },
    { clave: "desempleo", etiqueta: "cfgDesempleo", tipo: "pct" },
    { clave: "formacion", etiqueta: "cfgFormacion", tipo: "pct" },
    { clave: "mei", etiqueta: "cfgMei", tipo: "pct" },
  ],
};

export default function ConfigNominaModal({
  abierto,
  empresaId,
  onClose,
  onGuardado,
}: {
  abierto: boolean;
  empresaId?: string;
  onClose: () => void;
  onGuardado: () => void;
}) {
  const { t } = useI18n();
  const { toast } = useUi();
  const [cfg, setCfg] = useState<ApiNominaConfig | null>(null);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [prima, setPrima] = useState(true);
  const [otros, setOtros] = useState<(ApiConceptoNomina & { modo: "pct" | "valor" })[]>([]);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setCfg(null);
    NominaController.verConfig(empresaId)
      .then((c) => {
        setCfg(c);
        const v: Record<string, string> = {};
        for (const campo of CAMPOS[c.pais] ?? []) {
          const actual = c.valores[campo.clave];
          const def = c.porDefecto[campo.clave];
          /* Solo se rellena lo que la empresa cambió; lo demás queda como guía */
          v[campo.clave] = actual !== def && actual != null ? String(actual) : "";
        }
        setValores(v);
        setPrima(c.valores.prima !== false);
        setOtros(c.otros.map((o) => ({ ...o, modo: o.pct != null ? "pct" : "valor" })));
      })
      .catch((e) => toast(e instanceof Error ? e.message : t("common.error"), "error"));
  }, [abierto, empresaId, t, toast]);

  const guardar = async () => {
    if (!cfg) return;
    setGuardando(true);
    try {
      const datos: Record<string, number | boolean | undefined> = {};
      for (const campo of CAMPOS[cfg.pais] ?? []) {
        const v = valores[campo.clave];
        datos[campo.clave] = v === "" || v == null ? undefined : Number(v.replace(",", "."));
      }
      if (cfg.pais === "CO") datos.prima = prima;
      await NominaController.guardarConfig({
        ...datos,
        otros: otros
          .filter((o) => o.concepto.trim())
          .map((o) => ({
            concepto: o.concepto.trim(),
            tipo: o.tipo,
            ...(o.modo === "pct" ? { pct: Number(String(o.pct ?? 0).replace(",", ".")) } : { valor: Number(String(o.valor ?? 0).replace(",", ".")) }),
          })),
      }, empresaId);
      onGuardado();
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    } finally {
      setGuardando(false);
    }
  };

  const campos = cfg ? CAMPOS[cfg.pais] ?? [] : [];
  const soloLectura = cfg ? !cfg.editable : false;

  return (
    <Modal open={abierto} onClose={() => !guardando && onClose()} maxWidth={720}>
      <div className={styles.modal}>
        <span className={styles.icono}><Icon name="settings" width={22} height={22} /></span>
        <h3>{t("nomina.cfgTitulo")}{cfg ? ` · ${cfg.empresaNombre}` : ""}</h3>
        <p className={styles.sub}>{t("nomina.cfgSub")}</p>

        {!cfg ? (
          <div className={styles.cargando}><span className={styles.spinner} /></div>
        ) : (
          <>
            {campos.length > 0 ? (
              <>
                <h4 className={styles.seccion}>{t(cfg.pais === "CO" ? "nomina.cfgLeyCO" : "nomina.cfgLeyES")}</h4>
                <div className={styles.grid}>
                  {campos.map((c) => (
                    <label key={c.clave} className={styles.campo}>
                      <span>{t(`nomina.${c.etiqueta}`)}{c.tipo === "pct" ? " (%)" : ` (${cfg.moneda})`}</span>
                      <input
                        type="number" min={0} max={c.tipo === "pct" ? 100 : undefined} step="any" disabled={soloLectura}
                        value={valores[c.clave] ?? ""} placeholder={String(cfg.porDefecto[c.clave] ?? "")}
                        onChange={(e) => setValores((v) => ({ ...v, [c.clave]: e.target.value }))}
                      />
                      <small>{t("nomina.cfgOficial", { v: String(cfg.porDefecto[c.clave] ?? "—") })}</small>
                    </label>
                  ))}
                </div>
                {cfg.pais === "CO" && (
                  <label className={styles.switch}>
                    <input type="checkbox" checked={prima} disabled={soloLectura} onChange={(e) => setPrima(e.target.checked)} />
                    <span>{t("nomina.cfgPrima")}</span>
                  </label>
                )}
              </>
            ) : (
              <p className={styles.aviso}>{t("nomina.reglaOtro")}</p>
            )}

            <h4 className={styles.seccion}>{t("nomina.cfgOtros")}</h4>
            <p className={styles.sub}>{t("nomina.cfgOtrosSub")}</p>
            <div className={styles.otros}>
              <AnimatePresence initial={false}>
                {otros.map((o, i) => (
                  <motion.div key={i} className={styles.otro} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                    <input className={styles.otroNombre} value={o.concepto} maxLength={60} placeholder={t("nomina.cfgConceptoPh")} disabled={soloLectura}
                      onChange={(e) => setOtros((l) => l.map((x, j) => (j === i ? { ...x, concepto: e.target.value } : x)))} />
                    <select value={o.tipo} disabled={soloLectura} onChange={(e) => setOtros((l) => l.map((x, j) => (j === i ? { ...x, tipo: e.target.value as "DEVENGO" | "DEDUCCION" } : x)))}>
                      <option value="DEDUCCION">{t("nomina.cfgDescuento")}</option>
                      <option value="DEVENGO">{t("nomina.cfgPago")}</option>
                    </select>
                    <select value={o.modo} disabled={soloLectura} onChange={(e) => setOtros((l) => l.map((x, j) => (j === i ? { ...x, modo: e.target.value as "pct" | "valor" } : x)))}>
                      <option value="pct">%</option>
                      <option value="valor">{cfg.moneda}</option>
                    </select>
                    <input type="number" min={0} step="any" disabled={soloLectura} className={styles.otroValor}
                      value={o.modo === "pct" ? o.pct ?? "" : o.valor ?? ""}
                      onChange={(e) => setOtros((l) => l.map((x, j) => (j === i ? { ...x, [o.modo === "pct" ? "pct" : "valor"]: e.target.value === "" ? undefined : Number(e.target.value) } : x)))} />
                    {!soloLectura && (
                      <button type="button" className={styles.quitar} onClick={() => setOtros((l) => l.filter((_, j) => j !== i))} aria-label={t("common.delete")}>
                        <Icon name="trash" width={15} height={15} />
                      </button>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
              {!soloLectura && otros.length < 12 && (
                <button type="button" className={styles.anadir} onClick={() => setOtros((l) => [...l, { concepto: "", tipo: "DEDUCCION", pct: undefined, modo: "pct" }])}>
                  <Icon name="plus" width={14} height={14} /> {t("nomina.cfgAnadir")}
                </button>
              )}
            </div>
            {soloLectura && <p className={styles.aviso}>{t("nomina.cfgSoloLectura")}</p>}
          </>
        )}
        <ModalActions>
          <Button variant="ghost" onClick={onClose} disabled={guardando}>{t("nomina.cancelar")}</Button>
          {!soloLectura && <Button onClick={guardar} disabled={guardando || !cfg}>{t("nomina.guardar")}</Button>}
        </ModalActions>
      </div>
    </Modal>
  );
}
