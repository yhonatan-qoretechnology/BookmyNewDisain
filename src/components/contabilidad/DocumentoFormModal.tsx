"use client";
/* ============================================================
   DocumentoFormModal — subir un documento o editar sus datos
   ------------------------------------------------------------
   Un solo formulario para las dos cosas: al editar no se cambia el
   archivo (para eso se sube otro), así que la zona de adjunto solo
   aparece en el alta.
============================================================ */
import { useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import {
  Documento,
  DocumentoFormulario,
  DocumentosController,
  EXTENSIONES_DOCUMENTO,
  MAX_ETIQUETAS,
  TIPOS_DOCUMENTO,
  TipoDocumento,
  etiquetasDeTexto,
  extensionDe,
  fmtTamano,
  problemaDeArchivo,
} from "@/controllers/ContabilidadController";
import { useI18n } from "@/i18n";
import { useUi } from "@/context/UiContext";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Modal from "@/components/facturacion/Modal";
import base from "@/components/facturacion/facturacion.module.css";
import styles from "./contabilidad.module.css";

const VACIO: DocumentoFormulario = {
  titulo: "", tipo: "OTRO", tercero: "", numero: "", importe: "",
  fechaDocumento: "", venceEl: "", etiquetas: "", notas: "",
};

const desdeDocumento = (d: Documento): DocumentoFormulario => ({
  titulo: d.titulo,
  tipo: d.tipo,
  tercero: d.tercero,
  numero: d.numero,
  importe: d.importe === null ? "" : String(d.importe),
  fechaDocumento: d.fechaDocumento,
  venceEl: d.venceEl,
  etiquetas: d.etiquetas.join(", "),
  notas: d.notas,
});

/** "Contrato_alquiler-2026.pdf" → "Contrato alquiler 2026" */
const tituloDeArchivo = (nombre: string) =>
  nombre.slice(0, nombre.length - extensionDe(nombre).length).replace(/[_-]+/g, " ").trim().slice(0, 160);

function Contenido({
  documento,
  empresaId,
  onClose,
  onSaved,
}: {
  documento: Documento | null;
  empresaId?: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, locale } = useI18n();
  const { toast } = useUi();
  const fileRef = useRef<HTMLInputElement>(null);
  const editando = !!documento;

  const [f, setF] = useState<DocumentoFormulario>(documento ? desdeDocumento(documento) : VACIO);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const cambiar = <K extends keyof DocumentoFormulario>(campo: K, valor: DocumentoFormulario[K]) => {
    setF((previo) => ({ ...previo, [campo]: valor }));
    setError("");
  };

  const elegirArchivo = (file?: File | null) => {
    if (!file) return;
    const problema = problemaDeArchivo(file);
    if (problema) return setError(t(`contabilidad.doc.${problema}`));
    setError("");
    setArchivo(file);
    /* El nombre del archivo suele ser un buen título: se propone, sin
       pisar lo que ya haya escrito. */
    setF((previo) => (previo.titulo.trim() ? previo : { ...previo, titulo: tituloDeArchivo(file.name) }));
  };

  const guardar = async () => {
    if (guardando) return;
    if (!editando && !archivo) return setError(t("contabilidad.doc.errArchivo"));
    if (!f.titulo.trim()) return setError(t("contabilidad.doc.errTitulo"));
    if (f.importe.trim() !== "" && !(Number(f.importe) >= 0)) return setError(t("contabilidad.doc.errImporte"));
    if (etiquetasDeTexto(f.etiquetas).length > MAX_ETIQUETAS) {
      return setError(t("contabilidad.doc.errEtiquetas", { n: MAX_ETIQUETAS }));
    }
    if (f.fechaDocumento && f.venceEl && f.venceEl < f.fechaDocumento) {
      return setError(t("contabilidad.doc.errFechas"));
    }

    setGuardando(true);
    try {
      if (documento) await DocumentosController.actualizar(documento.id, f);
      else await DocumentosController.subir(archivo!, f, empresaId);
      toast(t(editando ? "contabilidad.doc.actualizado" : "contabilidad.doc.subido"), "success");
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      title={t(editando ? "contabilidad.doc.editarTitulo" : "contabilidad.doc.subirTitulo")}
      subtitle={editando ? documento!.archivoNombre : t("contabilidad.doc.subirSub")}
      onClose={onClose}
      size="lg"
      closeLabel={t("common.close")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={guardando}>{t("common.cancel")}</Button>
          <Button onClick={guardar} disabled={guardando}>
            <Icon name="check" />
            {guardando
              ? t(editando ? "common.saving" : "contabilidad.doc.subiendo")
              : t(editando ? "common.save" : "contabilidad.doc.subir")}
          </Button>
        </>
      }
    >
      <div className={base.formGrid}>
        {!editando && (
          <div className={`${base.field} ${base.full}`}>
            <span className={base.label}>
              {t("contabilidad.doc.archivo")}
              <span className={base.hint}>{t("contabilidad.doc.archivoHint")}</span>
            </span>

            {archivo ? (
              <div className={styles.archivoElegido}>
                <span className={styles.docIcono} aria-hidden>{extensionDe(archivo.name).slice(1)}</span>
                <div>
                  <b>{archivo.name}</b>
                  <small>{fmtTamano(archivo.size, locale)}</small>
                </div>
                <button type="button" className={styles.archivoQuitar} onClick={() => setArchivo(null)}>
                  {t("contabilidad.doc.quitar")}
                </button>
              </div>
            ) : (
              <div
                className={`${base.dropzone} ${arrastrando ? base.dropzoneActive : ""}`}
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
                onDragLeave={() => setArrastrando(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setArrastrando(false);
                  elegirArchivo(e.dataTransfer.files?.[0]);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileRef.current?.click(); }
                }}
              >
                <Icon name="paperclip" />
                <span className={base.dropzoneText}>{t("contabilidad.doc.archivoCta")}</span>
              </div>
            )}

            <input
              ref={fileRef}
              type="file"
              accept={EXTENSIONES_DOCUMENTO.join(",")}
              className={base.fileInput}
              onChange={(e) => { elegirArchivo(e.target.files?.[0]); e.target.value = ""; }}
            />
          </div>
        )}

        <div className={base.field}>
          <label className={base.label} htmlFor="doc-titulo">{t("contabilidad.doc.titulo")}</label>
          <input
            id="doc-titulo"
            className={base.input}
            value={f.titulo}
            maxLength={160}
            autoFocus={editando}
            placeholder={t("contabilidad.doc.tituloPh")}
            onChange={(e) => cambiar("titulo", e.target.value)}
          />
        </div>

        <div className={base.field}>
          <label className={base.label} htmlFor="doc-tipo">{t("contabilidad.doc.tipo")}</label>
          <div className={base.selectWrap}>
            <select
              id="doc-tipo"
              className={base.input}
              value={f.tipo}
              onChange={(e) => cambiar("tipo", e.target.value as TipoDocumento)}
            >
              {TIPOS_DOCUMENTO.map((tipo) => (
                <option key={tipo} value={tipo}>{t(`contabilidad.tipos.${tipo}`)}</option>
              ))}
            </select>
            <svg className={base.caret} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </div>
        </div>

        <div className={base.field}>
          <label className={base.label} htmlFor="doc-tercero">
            {t("contabilidad.doc.tercero")}
            <span className={base.hint}>{t("contabilidad.doc.opcional")}</span>
          </label>
          <input
            id="doc-tercero"
            className={base.input}
            value={f.tercero}
            maxLength={160}
            placeholder={t("contabilidad.doc.terceroPh")}
            onChange={(e) => cambiar("tercero", e.target.value)}
          />
        </div>

        <div className={base.field}>
          <label className={base.label} htmlFor="doc-numero">
            {t("contabilidad.doc.numero")}
            <span className={base.hint}>{t("contabilidad.doc.opcional")}</span>
          </label>
          <input
            id="doc-numero"
            className={base.input}
            value={f.numero}
            maxLength={60}
            placeholder={t("contabilidad.doc.numeroPh")}
            onChange={(e) => cambiar("numero", e.target.value)}
          />
        </div>

        <div className={base.field}>
          <label className={base.label} htmlFor="doc-fecha">
            {t("contabilidad.doc.fecha")}
            <span className={base.hint}>{t("contabilidad.doc.opcional")}</span>
          </label>
          <input
            id="doc-fecha"
            type="date"
            className={base.input}
            value={f.fechaDocumento}
            onChange={(e) => cambiar("fechaDocumento", e.target.value)}
          />
        </div>

        <div className={base.field}>
          <label className={base.label} htmlFor="doc-vence">
            {t("contabilidad.doc.vence")}
            <span className={base.hint}>{t("contabilidad.doc.venceHint")}</span>
          </label>
          <input
            id="doc-vence"
            type="date"
            className={base.input}
            value={f.venceEl}
            onChange={(e) => cambiar("venceEl", e.target.value)}
          />
        </div>

        <div className={base.field}>
          <label className={base.label} htmlFor="doc-importe">
            {t("contabilidad.doc.importe")}
            <span className={base.hint}>{t("contabilidad.doc.opcional")}</span>
          </label>
          <input
            id="doc-importe"
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            className={base.input}
            value={f.importe}
            onChange={(e) => cambiar("importe", e.target.value)}
          />
        </div>

        <div className={base.field}>
          <label className={base.label} htmlFor="doc-etiquetas">
            {t("contabilidad.doc.etiquetas")}
            <span className={base.hint}>{t("contabilidad.doc.etiquetasHint")}</span>
          </label>
          <input
            id="doc-etiquetas"
            className={base.input}
            value={f.etiquetas}
            placeholder={t("contabilidad.doc.etiquetasPh")}
            onChange={(e) => cambiar("etiquetas", e.target.value)}
          />
        </div>

        <div className={`${base.field} ${base.full}`}>
          <label className={base.label} htmlFor="doc-notas">
            {t("contabilidad.doc.notas")}
            <span className={base.hint}>{t("contabilidad.doc.opcional")}</span>
          </label>
          <textarea
            id="doc-notas"
            className={`${base.input} ${styles.textarea}`}
            value={f.notas}
            maxLength={1000}
            onChange={(e) => cambiar("notas", e.target.value)}
          />
        </div>
      </div>

      {error && (
        <p className={base.error} role="alert">
          <Icon name="x" /> {error}
        </p>
      )}
    </Modal>
  );
}

/* El AnimatePresence va aquí y no dentro de `Modal`, igual que en el
   resto de formularios: es quien retiene el nodo mientras se cierra.
   La `key` hace que cada apertura empiece con el formulario limpio. */
export default function DocumentoFormModal({
  open,
  documento,
  empresaId,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** Con documento: se editan sus datos. Sin él: se sube uno nuevo. */
  documento: Documento | null;
  /** Solo superadmin: la empresa a la que se sube. */
  empresaId?: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <Contenido
          key={documento?.id ?? "nuevo"}
          documento={documento}
          empresaId={empresaId}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </AnimatePresence>
  );
}
