"use client";
/* ============================================================
   PagarNominaModal — pagar la nómina de un empleado con comprobante
   ------------------------------------------------------------
   El negocio transfiere desde su banco y aquí sube el soporte
   (foto o PDF, hasta 10 MB) con la fecha del pago: el pago queda
   PAGADO y el comprobante, a la vista en la tabla. Si ya estaba
   pagado, solo cambia el comprobante.
============================================================ */
import { useEffect, useState } from "react";
import type { ApiNominaEmpleado } from "@/api/types";
import { NominaController } from "@/controllers/NominaController";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Modal, { ModalActions } from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import styles from "./nominaModales.module.css";

const TIPOS = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_MB = 10;
const hoy = () => new Date().toISOString().slice(0, 10);

export default function PagarNominaModal({
  empleado,
  fmt,
  mes,
  onClose,
  onPagado,
}: {
  empleado: ApiNominaEmpleado | null;
  fmt: (n: number, e: ApiNominaEmpleado) => string;
  mes: string;
  onClose: () => void;
  onPagado: () => void;
}) {
  const { t } = useI18n();
  const { toast } = useUi();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [fecha, setFecha] = useState(hoy());
  const [enviando, setEnviando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);

  useEffect(() => {
    if (empleado) { setArchivo(null); setFecha(hoy()); }
  }, [empleado]);
  useEffect(() => {
    if (!archivo || !archivo.type.startsWith("image/")) { setVista(null); return; }
    const url = URL.createObjectURL(archivo);
    setVista(url);
    return () => URL.revokeObjectURL(url);
  }, [archivo]);

  const elegir = (f: File | undefined | null) => {
    if (!f) return;
    if (!TIPOS.includes(f.type)) { toast(t("nomina.soporteTipo"), "error"); return; }
    if (f.size > MAX_MB * 1024 * 1024) { toast(t("nomina.soportePesado", { mb: MAX_MB }), "error"); return; }
    setArchivo(f);
  };

  const pago = empleado?.pago;
  const yaPagado = pago?.estado === "PAGADO";

  const confirmar = async () => {
    if (!empleado?.pago || !archivo) return;
    setEnviando(true);
    try {
      await NominaController.subirComprobante(empleado.pago.id, archivo, !yaPagado, fecha);
      toast(yaPagado ? t("nomina.soporteOk") : t("nomina.pagadoConSoporte", { nombre: empleado.nombre }), "success");
      onPagado();
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal open={!!pago} onClose={() => !enviando && onClose()} maxWidth={560}>
      {empleado && pago && (
        <div className={styles.modal}>
          <span className={styles.icono}><Icon name="wallet" width={22} height={22} /></span>
          <h3>{yaPagado ? t("nomina.cambiarSoporte") : t("nomina.pagarTitulo", { nombre: empleado.nombre })}</h3>
          <p className={styles.sub}>{t("nomina.pagarSub", { mes })}</p>

          <div className={styles.resumenPago}>
            <div><span>{t("nomina.netoPagar")}</span><b>{fmt(pago.neto, empleado)}</b></div>
            <div><span>{t("nomina.colMetodo")}</span><b>{t(`nomina.met${pago.metodo}`)}</b></div>
            <div><span>{t("nomina.colComprobante")}</span><b>#{pago.comprobante}</b></div>
          </div>

          {!yaPagado && (
            <label className={styles.campo} style={{ marginTop: 16 }}>
              <span>{t("nomina.fechaPago")}</span>
              <input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} />
            </label>
          )}

          <label
            className={`${styles.zona} ${arrastrando ? styles.zonaActiva : ""} ${archivo ? styles.zonaLlena : ""}`}
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastrando(false); elegir(e.dataTransfer.files?.[0]); }}
          >
            <input type="file" accept={TIPOS.join(",")} hidden onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ""; }} />
            {archivo ? (
              <div className={styles.archivo}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {vista ? <img src={vista} alt="" /> : <span className={styles.pdf}><Icon name="fileText" width={26} height={26} />PDF</span>}
                <div>
                  <b>{archivo.name}</b>
                  <small>{Math.ceil(archivo.size / 1024)} KB · {t("nomina.cambiarArchivo")}</small>
                </div>
              </div>
            ) : (
              <>
                <span className={styles.zonaIcono}><Icon name="download" width={22} height={22} /></span>
                <b>{t("nomina.soporteArrastra")}</b>
                <small>{t("nomina.soporteFormatos", { mb: MAX_MB })}</small>
              </>
            )}
          </label>

          <ModalActions>
            <Button variant="ghost" onClick={onClose} disabled={enviando}>{t("nomina.cancelar")}</Button>
            <Button onClick={confirmar} disabled={enviando || !archivo}>
              <Icon name="check" /> {enviando ? t("nomina.procesando") : yaPagado ? t("nomina.guardar") : t("nomina.confirmarPago")}
            </Button>
          </ModalActions>
        </div>
      )}
    </Modal>
  );
}
