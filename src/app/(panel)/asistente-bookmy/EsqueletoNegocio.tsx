/* ============================================================
   Esqueleto del asistente del negocio (dueño y admin de sede):
   el marco del chat (ChatAsistente) con sus mismas clases, al alto
   de la ventana. Dentro, lo que enseña el chat mientras llega la
   conversación: la cabecera, una burbuja en carga y la barra de
   escribir. Así, al llegar el estado y luego la conversación, el
   marco no se mueve.
   Sin hooks ni "use client": lo usan loading.tsx y
   AsistenteNegocio mientras llega el estado. Si cambia el chat,
   cambia esto con él.
============================================================ */
import { SkeletonPage, Bone } from "@/components/ui/Skeleton";
import chat from "@/components/asistente/asistente.module.css";
import styles from "./asistente-negocio.module.css";

export default function EsqueletoNegocio() {
  return (
    <SkeletonPage>
      <div className={`${chat.chat} ${chat.chatPagina}`}>
        <div className={`${chat.cabecera} ${styles.esqueletoCabecera}`}>
          <Bone w={38} h={38} shape="circle" />
          {/* El nombre, el negocio y «En línea» con los mensajes de hoy */}
          <div className={chat.identidad}>
            <Bone w="45%" h={19} />
            <Bone w="65%" h={17} />
            <Bone w="40%" h={17} />
          </div>
          {/* «Nueva conversación»: en el móvil, solo el + */}
          <Bone w={150} h={36} shape="pill" className={styles.nuevaAncha} />
          <Bone w={44} h={44} shape="circle" className={styles.nuevaMovil} />
        </div>
        <div className={chat.mensajes}>
          <div className={`${chat.fila} ${chat.filaAsistente}`}>
            <Bone w={240} h={56} className={chat.cargando} />
          </div>
        </div>
        <div className={chat.barra}>
          <Bone h={44} shape="pill" style={{ flex: 1 }} />
          <Bone w={44} h={44} shape="circle" />
        </div>
      </div>
    </SkeletonPage>
  );
}
