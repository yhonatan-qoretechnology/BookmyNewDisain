"use client";
/* ============================================================
   ImagenesAdjuntas — hasta 2 imágenes de 100 KB como máximo
   ------------------------------------------------------------
   Lo usan Campañas y Plantillas. El límite se le dice al usuario
   antes de elegir, y si la imagen pesa más se le avisa con su
   peso real. El backend vuelve a comprobarlo.
   `abrir()` deja que otro botón (el de la barra del editor) use
   el mismo selector de archivo.
============================================================ */
import { forwardRef, useImperativeHandle, useRef } from "react";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Icon from "@/components/ui/Icon";
import styles from "./marketing.module.css";

export const MAX_IMAGENES = 2;
export const MAX_IMAGEN_KB = 100;
const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp"];

export interface ImagenAdjunta {
  nombre: string;
  kb: number;
  /** data URL */
  url: string;
}

export interface ImagenesAdjuntasHandle {
  abrir: () => void;
}

const leerDataUrl = (f: File) =>
  new Promise<string>((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(r.error);
    r.readAsDataURL(f);
  });

/** Las data URL guardadas (plantilla) → imágenes con su peso. */
export function desdeDataUrls(urls: string[] | null | undefined, nombre: string): ImagenAdjunta[] {
  return (urls ?? []).slice(0, MAX_IMAGENES).map((url, i) => {
    const b64 = url.split(",")[1] ?? "";
    const bytes = Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0);
    return { nombre: `${nombre} ${i + 1}`, kb: Math.max(1, Math.ceil(bytes / 1024)), url };
  });
}

const ImagenesAdjuntas = forwardRef<ImagenesAdjuntasHandle, {
  imagenes: ImagenAdjunta[];
  onChange: (imagenes: ImagenAdjunta[]) => void;
}>(function ImagenesAdjuntas({ imagenes, onChange }, ref) {
  const { t } = useI18n();
  const { toast } = useUi();
  const fileRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({ abrir: () => fileRef.current?.click() }), []);

  const anadir = async (f: File | undefined) => {
    if (!f) return;
    if (!TIPOS_IMAGEN.includes(f.type)) { toast(t("marketing.imagenTipo"), "error"); return; }
    const kb = Math.ceil(f.size / 1024);
    if (f.size > MAX_IMAGEN_KB * 1024) {
      toast(t("marketing.imagenPesada", { kb, max: MAX_IMAGEN_KB }), "error");
      return;
    }
    if (imagenes.length >= MAX_IMAGENES) return;
    try {
      const url = await leerDataUrl(f);
      onChange([...imagenes, { nombre: f.name, kb, url }]);
    } catch {
      toast(t("imagen.errSubida"), "error");
    }
  };

  return (
    <div className={styles.imagenes}>
      <span className={styles.seccionTitulo}><Icon name="image" /> {t("marketing.imagenes")}</span>
      <p className={styles.aviso} style={{ marginTop: 0 }}>{t("marketing.imagenesLimite", { n: MAX_IMAGENES, kb: MAX_IMAGEN_KB })}</p>
      <div className={styles.imagenesFila}>
        {imagenes.map((img, i) => (
          <div key={i} className={styles.imagenItem}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={img.nombre} />
            <span>{img.kb} KB</span>
            <button
              type="button"
              className={styles.imagenQuitar}
              aria-label={t("marketing.quitarImagen", { nombre: img.nombre })}
              onClick={() => onChange(imagenes.filter((_, j) => j !== i))}
            >
              <Icon name="x" />
            </button>
          </div>
        ))}
        {imagenes.length < MAX_IMAGENES && (
          <label className={styles.imagenAnadir} onClick={(e) => { e.preventDefault(); fileRef.current?.click(); }}>
            <Icon name="plus" />
            <span>{t("marketing.anadirImagen")}</span>
          </label>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={TIPOS_IMAGEN.join(",")}
          hidden
          onChange={(e) => { void anadir(e.target.files?.[0]); e.target.value = ""; }}
        />
      </div>
    </div>
  );
});

export default ImagenesAdjuntas;
