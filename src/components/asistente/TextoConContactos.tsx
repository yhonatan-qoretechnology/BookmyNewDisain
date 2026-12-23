"use client";
/* ============================================================
   Un texto con sus contactos enmascarados enteros
   ------------------------------------------------------------
   Pinta el texto tal cual, pero cada contacto enmascarado («…201»,
   «i***@example.com») va en un <span> que no se parte por dentro
   (contactos.ts y .contacto en asistente.module.css). Lo usan las
   burbujas y las tarjetas del chat (y su transcripción) y el último
   mensaje de la tabla de conversaciones del control.
============================================================ */
import { trozosConContactos } from "./contactos";
import styles from "./asistente.module.css";

export default function TextoConContactos({ texto }: { texto: string }) {
  return (
    <>
      {trozosConContactos(texto).map((t, i) =>
        t.contacto ? (
          <span key={i} className={styles.contacto}>
            {t.texto}
          </span>
        ) : (
          t.texto
        )
      )}
    </>
  );
}
