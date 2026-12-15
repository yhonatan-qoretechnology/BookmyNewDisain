"use client";
/* ============================================================
   Chat de prueba del Asistente Bookmy (superadmin)
   ------------------------------------------------------------
   El mismo chat que verá un cliente en la app, contra el mismo
   endpoint. Como quien escribe no es CLIENT, el backend responde
   en MODO PRUEBA: hace todo igual pero no crea ni cancela citas.
============================================================ */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/api/http";
import { AsistenteApi } from "@/api/modules";
import type { ApiAccionAsistente, ApiEstadoAsistente, ApiMensajeAsistente } from "@/api/types";
import { useI18n } from "@/i18n";
import { useUi } from "@/context/UiContext";
import Icon from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/Button";
import MensajesAsistente from "./MensajesAsistente";
import styles from "./asistente.module.css";

const MAX_CARACTERES = 1000;

export default function ChatPrueba({ estado }: { estado: ApiEstadoAsistente | null }) {
  const { t } = useI18n();
  const { toast } = useUi();
  const [mensajes, setMensajes] = useState<ApiMensajeAsistente[]>([]);
  const [conversacionId, setConversacionId] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const lista = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const idTemporal = useRef(-1);

  /* La conversación de prueba que quedó abierta, si la hay. */
  useEffect(() => {
    AsistenteApi.conversacion()
      .then((c) => {
        setConversacionId(c.conversacionId);
        setMensajes(c.mensajes);
      })
      .catch(() => undefined);
  }, []);

  /* Siempre a la vista lo último. */
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [mensajes, enviando]);

  const enviar = useCallback(
    async (contenido: string, accion?: ApiAccionAsistente) => {
      const limpio = contenido.trim().slice(0, MAX_CARACTERES);
      if (!limpio || enviando) return;
      const provisional: ApiMensajeAsistente = {
        id: idTemporal.current--,
        rol: "user",
        texto: limpio,
        tarjetas: [],
        createdAt: new Date().toISOString(),
      };
      setMensajes((m) => [...m, provisional]);
      setTexto("");
      setEnviando(true);
      try {
        const r = await AsistenteApi.chat(limpio, conversacionId, accion);
        setConversacionId(r.conversacionId);
        setMensajes((m) => [...m, r.mensaje]);
      } catch (e) {
        /* El mensaje no llegó: se quita y se devuelve al campo. */
        setMensajes((m) => m.filter((x) => x.id !== provisional.id));
        if (!accion) setTexto(limpio);
        if (e instanceof ApiError && e.status === 429) {
          const segundos = (e.body as { retryAfterSeconds?: number } | null)?.retryAfterSeconds ?? 10;
          toast(t("asistente.esperar", { n: segundos }), "error");
        } else {
          toast(e instanceof Error ? e.message : t("common.error"), "error");
        }
      } finally {
        setEnviando(false);
        campo.current?.focus();
      }
    },
    [conversacionId, enviando, t, toast]
  );

  const reiniciar = async () => {
    try {
      await AsistenteApi.nueva();
      setConversacionId(null);
      setMensajes([]);
      toast(t("asistente.reiniciado"), "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    }
  };

  const vacio = mensajes.length === 0;
  const encendido = estado?.disponible ?? false;

  return (
    <div className={styles.chat}>
      <div className={styles.cabecera}>
        <span className={styles.avatar} aria-hidden />
        <div className={styles.identidad}>
          <b>{estado?.nombre ?? "Asistente Bookmy"}</b>
          <span className={styles.estado}>
            <span className={`${styles.punto} ${encendido ? "" : styles.puntoApagado}`} aria-hidden />
            {encendido ? t("asistente.enLinea") : t("asistente.apagado")}
          </span>
        </div>
        <span className={styles.pildoraPrueba}>{t("asistente.modoPrueba")}</span>
        <IconButton type="button" onClick={() => void reiniciar()} aria-label={t("asistente.reiniciar")} title={t("asistente.reiniciar")} disabled={enviando}>
          <Icon name="refresh" />
        </IconButton>
      </div>

      <div className={styles.mensajes} ref={lista} aria-live="polite">
        {vacio && estado && (
          <div className={`${styles.fila} ${styles.filaAsistente}`}>
            <div className={`${styles.burbuja} ${styles.burbujaAsistente}`}>{estado.saludo}</div>
            <div className={styles.sugerencias}>
              {estado.sugerencias.map((s) => (
                <button key={s} type="button" className={styles.sugerencia} onClick={() => void enviar(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        <MensajesAsistente mensajes={mensajes} onAccion={enviando ? undefined : (txt, accion) => void enviar(txt, accion)} />
        {enviando && (
          <div className={`${styles.fila} ${styles.filaAsistente}`}>
            <div className={`${styles.burbuja} ${styles.burbujaAsistente} ${styles.escribiendo}`} role="status" aria-label={t("asistente.escribiendo")}>
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>

      <form
        className={styles.barra}
        onSubmit={(e) => {
          e.preventDefault();
          void enviar(texto);
        }}
      >
        <textarea
          ref={campo}
          rows={1}
          value={texto}
          maxLength={MAX_CARACTERES}
          placeholder={t("asistente.placeholder")}
          aria-label={t("asistente.placeholder")}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void enviar(texto);
            }
          }}
        />
        <button type="submit" className={styles.enviar} disabled={enviando || !texto.trim()} aria-label={t("asistente.enviar")}>
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}
