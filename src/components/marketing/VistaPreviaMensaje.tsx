"use client";
/* ============================================================
   VistaPreviaMensaje — cómo le llega el mensaje al cliente
   ------------------------------------------------------------
   WhatsApp: burbuja con las imágenes encima. Correo: remitente,
   asunto, texto con formato, imágenes y el botón de reservar.
   Las variables se rellenan con datos de ejemplo.
============================================================ */
import type { ApiCanalCampana } from "@/api/types";
import { useI18n } from "@/i18n";
import { aHtml, aHtmlWhatsapp } from "./formatoMensaje";
import styles from "./marketing.module.css";

export default function VistaPreviaMensaje({
  canal,
  negocio,
  asunto,
  mensaje,
  imagenes,
}: {
  canal: ApiCanalCampana;
  negocio: string;
  asunto: string;
  mensaje: string;
  imagenes: { nombre: string; url: string }[];
}) {
  const { t } = useI18n();
  const ejemplo = (texto: string) =>
    texto
      .replace(/\{\{\s*nombre\s*\}\}/g, "Ana")
      .replace(/\{\{\s*negocio\s*\}\}/g, negocio)
      .replace(/\{\{\s*enlace_reserva\s*\}\}/g, "https://bookmy.es");

  if (canal === "WHATSAPP") {
    return (
      <div className={styles.wa}>
        <div className={styles.waCab}>
          <span className={styles.waAvatar}>{negocio.charAt(0).toUpperCase()}</span>
          {negocio}
        </div>
        <div className={styles.waCuerpo}>
          {imagenes.map((img, i) => (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img key={i} src={img.url} alt="" className={styles.waImagen} />
          ))}
          <div className={styles.waBurbuja}>
            {mensaje
              ? <span dangerouslySetInnerHTML={{ __html: aHtmlWhatsapp(ejemplo(mensaje)) }} />
              : t("marketing.mensajePh")}
            <span className={styles.waHora}>10:24 ✓✓</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.mail}>
      <div className={styles.mailRemitente}>
        <span className={styles.mailAvatar}>{negocio.charAt(0).toUpperCase()}</span>
        <b>{negocio}</b>
      </div>
      <div className={styles.mailCuerpo}>
        <h4 className={styles.mailAsunto}>{ejemplo(asunto) || t("marketing.asunto")}</h4>
        {mensaje
          ? <div className={styles.mailTexto} dangerouslySetInnerHTML={{ __html: aHtml(ejemplo(mensaje)) }} />
          : <p className={styles.mailVacio}>{t("marketing.mensajePh")}</p>}
        {imagenes.map((img, i) => (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img key={i} src={img.url} alt={img.nombre} className={styles.mailImagen} />
        ))}
        <span className={styles.mailBoton}>{t("marketing.reservarBoton")} →</span>
      </div>
    </div>
  );
}
