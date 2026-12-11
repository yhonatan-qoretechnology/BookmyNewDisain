"use client";
/* ============================================================
   DocumentoVisorModal — ver un documento y su ficha
   ------------------------------------------------------------
   El archivo no tiene URL: se pide al API con la sesión y se
   enseña desde un blob. PDF e imágenes se ven aquí mismo; el
   resto (Excel, Word, ZIP…) se ofrece para descargar.
============================================================ */
import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { fmtFechaLarga } from "@/constants";
import {
  Documento,
  DocumentosController,
  fmtTamano,
  sePuedeVer,
} from "@/controllers/ContabilidadController";
import { useRegion } from "@/context/RegionContext";
import { useI18n } from "@/i18n";
import { useUi } from "@/context/UiContext";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Modal from "@/components/facturacion/Modal";
import styles from "./contabilidad.module.css";

function Contenido({ documento, onClose }: { documento: Documento; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { fmtMoneda } = useRegion();
  const { toast } = useUi();
  const visible = sePuedeVer(documento);

  const [url, setUrl] = useState<string | null>(null);
  const [fallo, setFallo] = useState("");
  const [descargando, setDescargando] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    let creada: string | null = null;
    DocumentosController.contenido(documento)
      .then((blob) => {
        if (!vivo) return;
        creada = URL.createObjectURL(blob);
        setUrl(creada);
      })
      .catch((e) => { if (vivo) setFallo(e instanceof Error ? e.message : t("common.error")); });
    return () => {
      vivo = false;
      if (creada) URL.revokeObjectURL(creada);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documento.id, visible]);

  const descargar = async () => {
    if (descargando) return;
    setDescargando(true);
    try {
      await DocumentosController.descargar(documento);
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    } finally {
      setDescargando(false);
    }
  };

  const dato = (etiqueta: string, valor: string) =>
    valor ? <div><dt>{etiqueta}</dt><dd>{valor}</dd></div> : null;

  return (
    <Modal
      title={documento.titulo}
      subtitle={`${t(`contabilidad.tipos.${documento.tipo}`)} · ${documento.archivoNombre}`}
      onClose={onClose}
      size="xl"
      closeLabel={t("common.close")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.close")}</Button>
          <Button onClick={descargar} disabled={descargando}>
            <Icon name="download" /> {t("common.download")}
          </Button>
        </>
      }
    >
      <div className={styles.visor}>
        {!visible ? (
          <div className={styles.visorMensaje}>
            <Icon name="fileText" />
            <span>{t("contabilidad.doc.sinVista")}</span>
          </div>
        ) : fallo ? (
          <div className={styles.visorMensaje} role="alert">
            <Icon name="x" />
            <span>{fallo}</span>
          </div>
        ) : !url ? (
          <div className={styles.visorMensaje}>
            <Icon name="loader" />
            <span>{t("common.loading")}</span>
          </div>
        ) : documento.mimeType === "application/pdf" ? (
          <iframe src={url} title={documento.titulo} />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={url} alt={documento.titulo} />
        )}
      </div>

      <dl className={styles.ficha}>
        {dato(t("contabilidad.doc.tercero"), documento.tercero)}
        {dato(t("contabilidad.doc.numero"), documento.numero)}
        {dato(t("contabilidad.doc.importe"), documento.importe === null ? "" : fmtMoneda(documento.importe))}
        {dato(t("contabilidad.doc.fecha"), documento.fechaDocumento && fmtFechaLarga(documento.fechaDocumento))}
        {dato(t("contabilidad.doc.vence"), documento.venceEl && fmtFechaLarga(documento.venceEl))}
        {dato(t("contabilidad.doc.tamano"), fmtTamano(documento.tamano, locale))}
        {dato(t("contabilidad.doc.subidoEl"), fmtFechaLarga(documento.subidoEl))}
        {dato(t("contabilidad.doc.subidoPor"), documento.subidoPor)}
        {dato(t("contabilidad.doc.etiquetas"), documento.etiquetas.join(", "))}
        {documento.notas && (
          <div className={styles.fichaNotas}><dt>{t("contabilidad.doc.notas")}</dt><dd>{documento.notas}</dd></div>
        )}
      </dl>
    </Modal>
  );
}

export default function DocumentoVisorModal({
  documento,
  onClose,
}: {
  documento: Documento | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {documento && <Contenido key={documento.id} documento={documento} onClose={onClose} />}
    </AnimatePresence>
  );
}
