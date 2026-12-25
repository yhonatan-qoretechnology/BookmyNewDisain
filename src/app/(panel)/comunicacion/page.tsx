"use client";
/* ============================================================
   Comunicación — chat entre sedes (View, demo)
============================================================ */
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { group, spring, stagger } from "@/lib/motion";
import { ProgressFill } from "@/components/motion/ProgressFill";
import { ComunicacionController } from "@/controllers/ComunicacionController";
import { ChatExportController, puedeExportarChats } from "@/controllers/ChatExportController";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useData } from "@/hooks/useData";
import { useChatSocket } from "@/hooks/useChatSocket";
import { useI18n } from "@/i18n";
import { Bone } from "@/components/ui/Skeleton";
import Icon from "@/components/ui/Icon";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { fotoUrl, initials } from "@/constants";
import type { Canal, Mensaje } from "@/models";
import EmojiPicker from "emoji-picker-react";
import styles from "./comunicacion.module.css";

/** Burbujas que entran en cascada (MOTION_SPEC.md §6.12, referencia 08).
 *
 *  Una conversación larga trae cientos de mensajes y, a 50 ms cada uno,
 *  la cascada duraría medio minuto y rompería el tope de "~20 elementos
 *  con blur a la vez" de la §9. Solo se anima la cola —lo que de verdad
 *  se ve, porque el chat arranca abajo del todo—, y lo anterior aparece
 *  ya puesto. Los mensajes nuevos que llegan después caen dentro de esta
 *  ventana, así que entran con su burbuja igualmente. */
const BURBUJAS_ANIMADAS = 14;

/** Burbuja: crece desde su esquina con desenfoque (§6.12). */
const burbuja: Variants = {
  hidden: { opacity: 0, scale: 0.8, filter: "blur(8px)" },
  show: {
    opacity: 1,
    scale: 1,
    filter: "blur(0px)",
    transition: {
      scale: spring.indicator,
      opacity: { duration: 0.25 },
      filter: { duration: 0.3 },
    },
    /* Obligatorio (§3.1): con un filter puesto, el visor de imagen y el
       de PDF que se abren desde la burbuja dejarían de centrarse. */
    transitionEnd: { filter: "none" },
  },
  exit: { opacity: 0, filter: "blur(6px)", transition: { duration: 0.2 } },
};

/** Sondeo de la conversación activa (el backend también ofrece
    Socket.IO; esta vista usa la vía REST del ChatMessageModule). */
const POLL_MS = 5000;
/* Con el socket conectado, el sondeo solo es una red de seguridad */
const POLL_MS_SOCKET = 30000;

/** Restricciones del endpoint POST /ChatMessage/upload. */
const ADJUNTO_TIPOS = ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf"];
const ADJUNTO_MAX_BYTES = 10 * 1024 * 1024;
const AUDIO_EXT = /\.(webm|mp3|wav|ogg|m4a)(\?.*)?$/i;
/** Límite de duración de una nota de voz — POST /ChatMessage/upload-audio. */
const AUDIO_MAX_SEC = 180;

/** Nombre de archivo a partir de una URL (última porción del path). */
function nombreArchivo(url: string): string {
  try {
    const limpio = url.split("?")[0].split("#")[0];
    return decodeURIComponent(limpio.substring(limpio.lastIndexOf("/") + 1)) || "archivo";
  } catch {
    return "archivo";
  }
}

/** Formatea segundos como m:ss (para el cronómetro de grabación). */
function formatoTiempo(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/**
 * Contenido de una burbuja: imagen en miniatura, ícono de archivo/PDF,
 * reproductor de audio (mensajes antiguos) o texto simple.
 */
function ContenidoMensaje({
  m,
  onImageClick,
  onFileClick,
}: {
  m: Mensaje;
  onImageClick: (url: string) => void;
  onFileClick: (url: string, nombre: string) => void;
}) {
  const esImagen = m.messageType === "IMAGE" && !!m.fileUrl;
  const esNotaVoz = m.messageType === "AUDIO" && !!m.fileUrl;
  const esAudio = !!m.fileUrl && AUDIO_EXT.test(m.fileUrl);
  const esArchivo = m.messageType === "FILE" && !!m.fileUrl && !esAudio;
  const esAudioLegado = !m.fileUrl && !!m.texto && m.texto.startsWith("[Archivo:");
  const caption = m.texto && !m.texto.startsWith("[Archivo:") ? m.texto : "";

  return (
    <>
      {esImagen && (
        <button
          type="button"
          onClick={() => onImageClick(m.fileUrl!)}
          className={styles.messageImageLink}
          aria-label="Ver imagen"
        >
          <img src={m.fileUrl!} alt={caption || "Imagen adjunta"} loading="lazy" className={styles.messageImage} />
        </button>
      )}
      {(esNotaVoz || (m.messageType === "FILE" && m.fileUrl && esAudio)) && (
        <div className={styles.messageAudio}>
          <audio controls src={m.fileUrl!} className={styles.messageAudioPlayer} />
        </div>
      )}
      {esArchivo && (
        <button
          type="button"
          onClick={() => onFileClick(m.fileUrl!, nombreArchivo(m.fileUrl!))}
          className={styles.messageFile}
          aria-label="Ver archivo"
        >
          <Icon name="fileText" width={26} height={26} className={styles.messageFileIcon} />
          <span className={styles.messageFileName}>{nombreArchivo(m.fileUrl!)}</span>
        </button>
      )}
      {esAudioLegado && (
        <div className={styles.messageAudio}>
          <audio controls className={styles.messageAudioPlayer} />
        </div>
      )}
      {caption && <span className={esImagen || esArchivo ? styles.messageCaption : undefined}>{caption}</span>}
    </>
  );
}

/**
 * Avatar de un contacto del chat: muestra su foto de perfil y cae a
 * las iniciales si no tiene o si la imagen falla al cargar.
 */
function ChatAvatar({
  nombre,
  foto,
  online = false,
  className = "",
}: {
  nombre: string;
  foto?: string | null;
  online?: boolean;
  className?: string;
}) {
  const [error, setError] = useState(false);
  const src = error ? null : fotoUrl(foto);
  const base = `${styles.comAv} ${online ? styles.online : ""} ${className}`.trim();
  return src ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      className={`${base} ${styles.comAvImg}`}
      onError={() => setError(true)}
    />
  ) : (
    <span className={base}>{initials(nombre)}</span>
  );
}

export default function ComunicacionPage() {
  const { t } = useI18n();
  const { session } = useSession();
  const { toast } = useUi();
  const [canalId, setCanalId] = useState("");
  const [texto, setTexto] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [showAddContact, setShowAddContact] = useState(false);
  const [modalSearchTerm, setModalSearchTerm] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  /** Adjunto en curso de subida (imagen/PDF/audio) para mostrar una
      burbuja "enviando…" con miniatura/ícono hasta que termine. */
  const [subiendo, setSubiendo] = useState<
    | { tipo: "imagen"; previewUrl: string; nombre: string }
    | { tipo: "pdf"; nombre: string }
    | { tipo: "audio"; nombre: string }
    | null
  >(null);
  /** URL de la imagen ampliada en el visor modal (null = cerrado). */
  const [imagenAmpliada, setImagenAmpliada] = useState<string | null>(null);
  /** Archivo (PDF) abierto en el visor modal (null = cerrado). */
  const [archivoAmpliado, setArchivoAmpliado] = useState<{ url: string; nombre: string } | null>(null);
  /** Grabación de nota de voz en curso. */
  const [grabando, setGrabando] = useState(false);
  const [tiempoGrabacion, setTiempoGrabacion] = useState(0);
  const reduce = useReducedMotion();
  const msgsRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const grabacionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /* Contactos — GET /ChatMessage/contacts/:userId */
  const { data: canales, loading: cargandoCanales, reload: reloadCanales } = useData(
    () => ComunicacionController.getCanales(session),
    [session?.id], []
  );
  
  const { data: searchResults, reload: reloadSearch } = useData(
    () => searchTerm ? ComunicacionController.buscarUsuarios(session, searchTerm) : Promise.resolve([]),
    [session?.id, searchTerm], []
  );
  
  const { data: allUsers } = useData(
    () => showAddContact ? ComunicacionController.buscarUsuarios(session, "") : Promise.resolve([]),
    [session?.id, showAddContact], []
  );

  /* En el modal, un correo completo se busca en toda la plataforma (como
     en el buscador lateral): así se encuentra a clientes, sedes y empresas
     de cualquier negocio, no solo a la gente del propio. */
  const correoModal = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(modalSearchTerm.trim());
  const { data: porCorreo, loading: buscandoCorreo } = useData(
    () => (showAddContact && correoModal
      ? ComunicacionController.buscarUsuarios(session, modalSearchTerm.trim())
      : Promise.resolve([])),
    [session?.id, showAddContact, correoModal ? modalSearchTerm.trim().toLowerCase() : ""], []
  );
  const usuariosModal = correoModal
    ? (porCorreo || [])
    : (allUsers || []).filter((u) =>
        !modalSearchTerm ||
        u.nombre.toLowerCase().includes(modalSearchTerm.toLowerCase()) ||
        u.sub.toLowerCase().includes(modalSearchTerm.toLowerCase())
      );
  
  const displayCanales = searchTerm ? (searchResults || []) : canales;
  
  useEffect(() => {
    if (!canalId && canales.length > 0) setCanalId(canales[0].id);
  }, [canales, canalId]);

  /* Persona encontrada en el buscador que aún no es contacto: se abre su
     chat igual (la cabecera sale de aquí hasta que llegue la lista nueva) */
  const [canalBuscado, setCanalBuscado] = useState<Canal | null>(null);
  const canal = canales.find((c) => c.id === canalId)
    || (canalBuscado?.id === canalId ? canalBuscado : null);

  /* Conversación — GET /ChatMessage/messages/:a/:b (con sondeo) */
  const { data: mensajes, reload } = useData(
    () => (canalId ? ComunicacionController.getMensajes(session, canalId) : Promise.resolve([])),
    [session?.id, canalId], []
  );
  /* ── Tiempo real ─────────────────────────────────────────
     Mensaje nuevo: si es de la conversación abierta se recarga (y se
     marca leído); si es de otra, sube su contador de no leídos. */
  const [noLeidos, setNoLeidos] = useState<Record<string, number>>({});
  const canalIdRef = useRef(canalId);
  useEffect(() => { canalIdRef.current = canalId; }, [canalId]);
  const yo = Number(session?.id);
  const { conectado, escribiendo, presencia, avisarEscribiendo, dejarDeEscribir } = useChatSocket(session?.id, {
    onMensaje: (m) => {
      const otro = String(m.sender_id === yo ? m.receiver_id : m.sender_id);
      if (otro === canalIdRef.current) {
        void reload();
        if (m.sender_id !== yo) void ComunicacionController.marcarLeido(session, otro);
      } else if (m.sender_id !== yo) {
        setNoLeidos((n) => ({ ...n, [otro]: (n[otro] || 0) + 1 }));
        /* Quien escribe por primera vez aún no está en la lista */
        if (!canales.some((c) => c.id === otro)) void reloadCanales();
      }
    },
    onLeido: () => { void reload(); },
  });

  useEffect(() => {
    if (!canalId) return;
    const timer = setInterval(() => { void reload(); }, conectado ? POLL_MS_SOCKET : POLL_MS);
    return () => clearInterval(timer);
  }, [canalId, reload, conectado]);

  /* Al cambiar de chat se deja de «escribir» en el anterior */
  const canalPrevioRef = useRef<string | null>(null);
  useEffect(() => {
    const previo = canalPrevioRef.current;
    if (previo && previo !== canalId) dejarDeEscribir(Number(previo));
    canalPrevioRef.current = canalId;
  }, [canalId, dejarDeEscribir]);

  useEffect(() => {
    msgsRef.current?.scrollTo({ top: msgsRef.current.scrollHeight, behavior: "smooth" });
  }, [canalId, mensajes.length, subiendo]);

  /**
   * Abre una conversación. Si la persona viene de una búsqueda (buscador
   * lateral o «Agregar nuevo contacto») y aún no es contacto, se guarda como
   * tal y se recarga la lista de la izquierda; mientras tanto el chat usa sus
   * datos para poder escribirle ya (sin ellos el envío no sabía a quién).
   */
  const abrirCanal = (id: string, encontrado?: Canal) => {
    void ComunicacionController.marcarLeido(session, id);
    setCanalId(id);
    setNoLeidos((n) => (n[id] ? { ...n, [id]: 0 } : n));
    if (canales.some((c) => c.id === id)) return;
    const nuevo = encontrado ?? (searchResults || []).find((c) => c.id === id);
    if (!nuevo) return;
    setCanalBuscado(nuevo);
    void ComunicacionController.agregarContacto(session, Number(id)).then((ok) => {
      if (ok) {
        void reloadCanales();
        setSearchTerm("");
      } else {
        toast(t("comunicacion.contactoError"), "error");
      }
    });
  };

  const handleEmojiClick = () => {
    setShowEmoji(!showEmoji);
  };

  const handleEmojiSelect = (emoji: any) => {
    setTexto(prev => prev + emoji.emoji);
    setShowEmoji(false);
  };

  const handleAttachmentClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file || !canal || subiendo) return;

    if (!ADJUNTO_TIPOS.includes(file.type)) {
      toast("Solo se permiten imágenes (JPG, PNG, GIF, WEBP) o PDF.", "error");
      return;
    }
    if (file.size > ADJUNTO_MAX_BYTES) {
      toast("El archivo supera el tamaño máximo permitido (10MB).", "error");
      return;
    }

    const esPdf = file.type === "application/pdf";
    const previewUrl = esPdf ? "" : URL.createObjectURL(file);
    setSubiendo(esPdf ? { tipo: "pdf", nombre: file.name } : { tipo: "imagen", previewUrl, nombre: file.name });
    try {
      await ComunicacionController.enviarMensaje(session, canal, "", file);
      await reload();
    } catch {
      toast("No se pudo enviar el adjunto. Inténtalo de nuevo.", "error");
    } finally {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSubiendo(null);
    }
  };

  /** Detiene el stream del micrófono y limpia el temporizador de grabación. */
  const liberarGrabacion = () => {
    if (grabacionTimerRef.current) {
      clearInterval(grabacionTimerRef.current);
      grabacionTimerRef.current = null;
    }
    audioStreamRef.current?.getTracks().forEach((track) => track.stop());
    audioStreamRef.current = null;
  };

  /** Pide permiso de micrófono y comienza a grabar una nota de voz. */
  const iniciarGrabacion = async () => {
    if (!canal || grabando || subiendo) return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      toast("Tu navegador no soporta grabación de audio.", "error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setTiempoGrabacion(0);
      setGrabando(true);
      grabacionTimerRef.current = setInterval(() => {
        setTiempoGrabacion((prev) => prev + 1);
      }, 1000);
    } catch {
      toast("No se pudo acceder al micrófono. Revisa los permisos del navegador.", "error");
    }
  };

  /** Detiene la grabación; si `enviar` es true, sube y envía la nota de voz. */
  const finalizarGrabacion = (enviarNota: boolean) => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    liberarGrabacion();
    setGrabando(false);
    recorder.onstop = async () => {
      const chunks = audioChunksRef.current;
      audioChunksRef.current = [];
      mediaRecorderRef.current = null;
      if (!enviarNota || !canal || chunks.length === 0) return;

      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (blob.size === 0) return;
      setSubiendo({ tipo: "audio", nombre: "Nota de voz" });
      try {
        await ComunicacionController.enviarAudio(session, canal, blob);
        await reload();
      } catch {
        toast("No se pudo enviar la nota de voz. Inténtalo de nuevo.", "error");
      } finally {
        setSubiendo(null);
      }
    };
    recorder.stop();
  };

  const cancelarGrabacion = () => finalizarGrabacion(false);
  const enviarGrabacion = () => finalizarGrabacion(true);

  /** Corta la grabación automáticamente y la envía al llegar al límite. */
  useEffect(() => {
    if (grabando && tiempoGrabacion >= AUDIO_MAX_SEC) {
      finalizarGrabacion(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grabando, tiempoGrabacion]);

  /** Corta el micrófono si se abandona la página mientras se graba. */
  useEffect(() => {
    return () => liberarGrabacion();
  }, []);

  /* ── Exportar la conversación (solo dueño / superadmin) ──── */
  const puedeExportar = puedeExportarChats(session);
  const etiquetasExport = {
    title: t("comunicacion.exportTitle"),
    me: t("comunicacion.exportMe"),
    footer: t("comunicacion.exportFooter", { fecha: new Date().toLocaleString() }),
    attachment: t("comunicacion.exportAttachment"),
  };
  const exportar = (formato: "pdf" | "txt") => {
    if (!canal) return;
    if (formato === "pdf") ChatExportController.descargarPdf(canal, mensajes, session, etiquetasExport);
    else ChatExportController.descargarTexto(canal, mensajes, session, etiquetasExport);
  };

  /** Envía por POST /ChatMessage/messages y recarga la conversación. */
  const enviar = async () => {
    const cuerpo = texto.trim();
    if (!cuerpo || !canal) return;
    setTexto("");
    dejarDeEscribir(Number(canal.id));
    await ComunicacionController.enviarMensaje(session, canal, cuerpo);
    await reload();
  };

  return (
    <div className={styles.comWrap}>
      <div className={styles.channels}>
        <div className={styles.searchContainer}>
          <Icon name="search" width={18} height={18} className={styles.searchIcon} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t("comunicacion.searchUsers")}
            className={styles.searchInput}
            aria-label={t("comunicacion.searchUsers")}
          />
          <button
            type="button"
            className={styles.addContactBtn}
            onClick={() => setShowAddContact(true)}
            aria-label={t("comunicacion.addContact")}
            title={t("comunicacion.addContact")}
          >
            <Icon name="plus" width={18} height={18} />
          </button>
        </div>
        {/* Mientras llegan las conversaciones: filas de esqueleto */}
        {cargandoCanales && displayCanales.length === 0 && !searchTerm && (
          <div aria-busy="true" style={{ display: "flex", flexDirection: "column", gap: 14, padding: "10px 6px" }}>
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Bone w={38} h={38} shape="circle" />
                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                  <Bone w="60%" h={12} />
                  <Bone w="85%" h={10} />
                </div>
              </div>
            ))}
          </div>
        )}
        {!(cargandoCanales && !searchTerm) && displayCanales.length === 0 && (
          <div className={styles.canalesVacios}>
            <Icon name="chat" width={22} height={22} />
            <strong>{t("comunicacion.emptyTitle")}</strong>
            <span>{t("comunicacion.emptyMsg")}</span>
          </div>
        )}
        {displayCanales.map((c) => (
          <button
            key={c.id}
            className={`${styles.comItem} ${c.id === canalId ? styles.comItemActive : ""}`}
            onClick={() => abrirCanal(c.id)}
          >
            <ChatAvatar nombre={c.nombre} foto={c.fotoPerfil} online={presencia[Number(c.id)] ?? c.online} />
            <span className={styles.comBody}>
              <span className={styles.comName}>{c.nombre}</span>
              <span className={styles.comSub}>{c.sub}</span>
            </span>
            {(noLeidos[c.id] || c.unread) > 0 && (
              <span className={styles.unread} aria-label={t("comunicacion.noLeidosAria", { n: noLeidos[c.id] || c.unread })}>
                {noLeidos[c.id] || c.unread}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className={styles.chat}>
        {canal && (
          <div className={styles.chatHead}>
            <ChatAvatar nombre={canal.nombre} foto={canal.fotoPerfil} online={presencia[Number(canal.id)] ?? canal.online} />
            <span className={styles.comBody}>
              <span className={styles.comName}>{canal.nombre}</span>
              {escribiendo[Number(canal.id)] ? (
                <span className={`${styles.comSub} ${styles.escribiendo}`} aria-live="polite">
                  {t("comunicacion.escribiendo")}
                </span>
              ) : (presencia[Number(canal.id)] ?? canal.online) ? (
                <span className={`${styles.comSub} ${styles.enLinea}`}>{t("comunicacion.enLinea")}</span>
              ) : (
                <span className={styles.comSub}>
                  {canal.encargado ? t("comunicacion.aCargo", { nombre: canal.encargado }) : canal.sub}
                </span>
              )}
              {canal.encargado && (escribiendo[Number(canal.id)] || (presencia[Number(canal.id)] ?? canal.online)) && (
                <span className={styles.comSub}>{t("comunicacion.aCargo", { nombre: canal.encargado })}</span>
              )}
            </span>
            {/* Descarga del histórico — solo para el dueño del negocio */}
            {puedeExportar && (
              <div className={styles.exportActions}>
                <button
                  type="button"
                  className={styles.exportBtn}
                  onClick={() => exportar("pdf")}
                  disabled={mensajes.length === 0}
                  title={t("comunicacion.exportPdf")}
                >
                  <Icon name="printer" width={16} height={16} />
                  {t("comunicacion.exportPdf")}
                </button>
                <button
                  type="button"
                  className={styles.exportBtn}
                  onClick={() => exportar("txt")}
                  disabled={mensajes.length === 0}
                  title={t("comunicacion.exportTxt")}
                >
                  <Icon name="invoice" width={16} height={16} />
                  {t("comunicacion.exportTxt")}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Las burbujas entran una tras otra cada 50 ms (§6.12). La `key`
            por conversación es lo que relanza la cascada al cambiar de
            chat; dentro de una misma conversación, los mensajes nuevos
            entran solos conforme llegan. */}
        <motion.div
          key={canalId}
          className={styles.chatMsgs}
          ref={msgsRef}
          variants={group(stagger.chat, 0.1)}
          initial={reduce ? false : "hidden"}
          animate="show"
        >
          {/* Sin conversación elegida, el lienzo quedaba en blanco y no se
              entendía que faltaba elegir un contacto. */}
          {!canal && (
            <div className={styles.sinCanal}>
              <Icon name="chat" width={26} height={26} />
              <strong>{t("comunicacion.pickChat")}</strong>
              <span>{t("comunicacion.pickChatMsg")}</span>
            </div>
          )}
          {mensajes.map((m, i) => {
            /* Solo la cola entra en cascada; el resto ya está puesto.
               Se decide con `variants` y no cambiando de etiqueta para que
               React no remonte la burbuja cuando el mensaje sale de la
               ventana al llegar otro: la haría parpadear. */
            const animada = !reduce && i >= mensajes.length - BURBUJAS_ANIMADAS;
            const saliente = m.dir === "out";
            return (
            <motion.div
              key={i}
              variants={animada ? burbuja : undefined}
              className={`${styles.msgRow} ${saliente ? styles.msgOut : ""} ${saliente ? styles.origenOut : styles.origenIn}`}
            >
              {/* Los mensajes entrantes son del contacto: se usa su foto */}
              {m.dir === "in" && (
                fotoUrl(canal?.fotoPerfil) ? (
                  <img
                    src={fotoUrl(canal?.fotoPerfil)!}
                    alt=""
                    loading="lazy"
                    className={`${styles.msgAv} ${styles.msgAvImg}`}
                  />
                ) : (
                  <span className={styles.msgAv}>{m.ini}</span>
                )
              )}
              <span className={styles.bubble}>
                <ContenidoMensaje
                  m={m}
                  onImageClick={setImagenAmpliada}
                  onFileClick={(url, nombre) => setArchivoAmpliado({ url, nombre })}
                />
                <span className={styles.msgHora}>
                  {m.hora}
                  {m.dir === "out" && (
                    <span
                      className={`${styles.check} ${m.leido ? styles.checkLeido : ""}`}
                      title={t(m.leido ? "comunicacion.leido" : "comunicacion.enviado")}
                      aria-label={t(m.leido ? "comunicacion.leido" : "comunicacion.enviado")}
                    >
                      {m.leido ? "✓✓" : "✓"}
                    </span>
                  )}
                </span>
              </span>
            </motion.div>
            );
          })}
          {subiendo && (
            <motion.div
              className={`${styles.msgRow} ${styles.msgOut} ${styles.origenOut}`}
              variants={reduce ? undefined : burbuja}
            >
              <span className={`${styles.bubble} ${styles.bubblePending}`}>
                <div className={styles.uploadingBox}>
                  {subiendo.tipo === "imagen" ? (
                    <img src={subiendo.previewUrl} alt="" className={styles.messageImage} />
                  ) : (
                    <div className={styles.messageFile}>
                      <Icon
                        name={subiendo.tipo === "audio" ? "mic" : "fileText"}
                        width={26}
                        height={26}
                        className={styles.messageFileIcon}
                      />
                      <span className={styles.messageFileName}>{subiendo.nombre}</span>
                    </div>
                  )}
                  <span className={styles.uploadingOverlay}>
                    <Icon name="loader" width={22} height={22} className={styles.spinner} />
                  </span>
                </div>
              </span>
            </motion.div>
          )}
        </motion.div>

        <div className={styles.chatInput}>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            accept={ADJUNTO_TIPOS.join(",")}
            className={styles.fileInput}
            aria-label="Adjuntar archivo"
          />
          {grabando ? (
            <div className={styles.recordingBar}>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={cancelarGrabacion}
                aria-label="Cancelar grabación"
                title="Cancelar"
              >
                <Icon name="trash" width={20} height={20} />
              </button>
              <span className={styles.recordingDot} aria-hidden="true" />
              <span className={styles.recordingTime}>
                {formatoTiempo(tiempoGrabacion)} / {formatoTiempo(AUDIO_MAX_SEC)}
              </span>
              {/* Cuánto queda del límite de la nota de voz. Va en modo
                  `live`: es un medidor que sigue a un dato que cambia cada
                  segundo, no una entrada que se revela una vez. */}
              <div className={styles.recordingProgreso}>
                <ProgressFill live value={(tiempoGrabacion / AUDIO_MAX_SEC) * 100} />
              </div>
              <Button onClick={enviarGrabacion} aria-label="Enviar nota de voz">
                <Icon name="send" />
              </Button>
            </div>
          ) : (
            <>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={handleEmojiClick}
                aria-label="Emoji"
                title="Emoji"
              >
                <Icon name="smile" width={20} height={20} />
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={handleAttachmentClick}
                disabled={!!subiendo}
                aria-label="Adjuntar"
                title="Adjuntar archivo"
              >
                {subiendo ? <Icon name="loader" width={20} height={20} className={styles.spinner} /> : <Icon name="paperclip" width={20} height={20} />}
              </button>
              <input
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                  if (canal && e.target.value.trim()) avisarEscribiendo(Number(canal.id));
                }}
                onKeyDown={(e) => { if (e.key === "Enter") enviar(); }}
                placeholder={canal ? t("comunicacion.writeTo", { canal: canal.nombre }) : "…"}
                aria-label={t("comunicacion.message")}
              />
              {texto.trim() ? (
                <Button onClick={enviar} aria-label={t("common.send")}>
                  <Icon name="send" /> {t("common.send")}
                </Button>
              ) : (
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={iniciarGrabacion}
                  disabled={!!subiendo || !canal}
                  aria-label="Grabar nota de voz"
                  title="Grabar nota de voz"
                >
                  <Icon name="mic" width={20} height={20} />
                </button>
              )}
            </>
          )}
        </div>
        {showEmoji && (
          <div className={styles.emojiPicker}>
            <EmojiPicker onEmojiClick={handleEmojiSelect} />
          </div>
        )}
        {showAddContact && (
          <div className={styles.modalOverlay} onClick={() => setShowAddContact(false)}>
            <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
              <div className={styles.modalHeader}>
                <h3>Agregar nuevo contacto</h3>
                <button
                  type="button"
                  className={styles.modalCloseBtn}
                  onClick={() => setShowAddContact(false)}
                  aria-label="Cerrar"
                >
                  <Icon name="x" width={20} height={20} />
                </button>
              </div>
              <div className={styles.modalBody}>
                <input
                  type="text"
                  value={modalSearchTerm}
                  onChange={(e) => setModalSearchTerm(e.target.value)}
                  placeholder={t("comunicacion.buscarContacto")}
                  className={styles.modalSearchInput}
                  autoFocus
                />
                <p className={styles.modalAyuda}>{t("comunicacion.buscarContactoAyuda")}</p>
                <div className={styles.usersList}>
                  {correoModal && !buscandoCorreo && usuariosModal.length === 0 && (
                    <p className={styles.modalSinResultado} role="alert">
                      {t("comunicacion.correoNoExiste", { correo: modalSearchTerm.trim() })}
                    </p>
                  )}
                  {usuariosModal
                    .map((u) => (
                    <button
                      key={u.id}
                      className={styles.userItem}
                      onClick={() => {
                        abrirCanal(u.id, u);
                        setShowAddContact(false);
                        setModalSearchTerm("");
                      }}
                    >
                      <ChatAvatar nombre={u.nombre} foto={u.fotoPerfil} />
                      <div className={styles.userInfo}>
                        <span className={styles.userName}>{u.nombre}</span>
                        <span className={styles.userEmail}>{u.sub}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Visor de imagen adjunta — se queda dentro del proyecto, no navega afuera */}
      <Modal open={!!imagenAmpliada} onClose={() => setImagenAmpliada(null)} maxWidth={720}>
        <div className={styles.imageModalHead}>
          <button
            type="button"
            className={styles.modalCloseBtn}
            onClick={() => setImagenAmpliada(null)}
            aria-label="Cerrar"
          >
            <Icon name="x" width={20} height={20} />
          </button>
        </div>
        {imagenAmpliada && (
          <img src={imagenAmpliada} alt="Imagen adjunta" className={styles.imageModalImg} />
        )}
      </Modal>

      {/* Visor de PDF — embebido en un iframe, se queda dentro del proyecto */}
      <Modal open={!!archivoAmpliado} onClose={() => setArchivoAmpliado(null)} maxWidth={880}>
        <div className={styles.pdfModalHead}>
          <span className={styles.pdfModalTitle}>{archivoAmpliado?.nombre}</span>
          <button
            type="button"
            className={styles.modalCloseBtn}
            onClick={() => setArchivoAmpliado(null)}
            aria-label="Cerrar"
          >
            <Icon name="x" width={20} height={20} />
          </button>
        </div>
        {archivoAmpliado && (
          <iframe src={archivoAmpliado.url} title={archivoAmpliado.nombre} className={styles.pdfModalFrame} />
        )}
      </Modal>
    </div>
  );
}
