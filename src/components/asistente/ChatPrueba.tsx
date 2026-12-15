"use client";
/* ============================================================
   Chat de prueba del Asistente Bookmy (superadmin)
   ------------------------------------------------------------
   El mismo chat que verá un cliente en la app, contra el mismo
   endpoint. Como quien escribe es el superadmin, el backend
   responde en MODO PRUEBA: hace todo igual pero no crea ni
   cancela citas. Funciona también con el interruptor general
   apagado, para probarlo antes de abrirlo a los clientes.

   Si un envío falla, el mensaje se quita y el texto vuelve al
   campo. NUNCA se reenvía solo: un turno puede tardar hasta un
   minuto y medio y, si el anterior sigue en marcha, el backend
   responde 409 («espera y vuelve a enviarlo»).
============================================================ */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/api/http";
import { AsistenteApi } from "@/api/modules";
import type { ApiAccionAsistente, ApiMensajeAsistente } from "@/api/types";
import { useI18n } from "@/i18n";
import { useUi } from "@/context/UiContext";
import Icon from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/Button";
import MensajesAsistente from "./MensajesAsistente";
import { textoDeError } from "./errores";
import styles from "./asistente.module.css";

const MAX_CARACTERES = 1000;

/** Cómo está el asistente, visto desde este chat:
    · en_linea: encendido para la app y con proveedor de IA.
    · apagado: apagado para la app; esta prueba sigue funcionando.
    · sin_proveedor: no hay clave de IA; responde un texto fijo.
    · solo_clientes: el rol no puede usarlo (no le pasa al superadmin). */
export type SituacionChat = "en_linea" | "apagado" | "sin_proveedor" | "solo_clientes";

const SITUACION: Record<SituacionChat, { clave: string; clase: string }> = {
  en_linea: { clave: "asistente.enLinea", clase: "" },
  apagado: { clave: "asistente.apagado", clase: styles.estadoApagado },
  sin_proveedor: { clave: "asistente.sinProveedor", clase: styles.estadoSinProveedor },
  solo_clientes: { clave: "asistente.soloClientes", clase: styles.estadoSoloClientes },
};

export default function ChatPrueba({
  nombre,
  saludo,
  sugerencias,
  situacion,
}: {
  nombre: string;
  saludo: string;
  sugerencias: string[];
  situacion: SituacionChat;
}) {
  const { t } = useI18n();
  const { toast } = useUi();
  const [mensajes, setMensajes] = useState<ApiMensajeAsistente[]>([]);
  const [conversacionId, setConversacionId] = useState<string | null>(null);
  /* Lo dice el backend en cada respuesta; para el superadmin, siempre sí. */
  const [modoPrueba, setModoPrueba] = useState(true);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  /* Candado inmediato: el estado tarda un render y un doble toque
     (o Intro repetido) mandaba dos veces el mismo mensaje. */
  const enCurso = useRef(false);
  const lista = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const idTemporal = useRef(-1);

  /* La conversación de prueba que quedó abierta, si la hay. Si llega
     cuando ya se ha escrito algo, no lo pisa. */
  useEffect(() => {
    AsistenteApi.conversacion()
      .then((c) => {
        setConversacionId((id) => id ?? c.conversacionId);
        setMensajes((m) => (m.length > 0 ? m : c.mensajes));
        setModoPrueba(c.modoPrueba);
      })
      .catch(() => undefined);
  }, []);

  /* Siempre a la vista lo último. */
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [mensajes, enviando]);

  const avisoDeFallo = useCallback(
    (e: unknown): string => {
      if (e instanceof ApiError && e.status === 429) {
        const segundos = (e.body as { retryAfterSeconds?: number } | null)?.retryAfterSeconds ?? 10;
        return t("asistente.esperar", { n: segundos });
      }
      /* 409: otro turno de esta conversación sigue en marcha. Se enseña
         lo que diga el servidor y la persona decide cuándo reenviar. */
      if (e instanceof ApiError && e.status === 409) {
        return /^HTTP \d+$/.test(e.message) ? t("asistente.ocupado") : e.message;
      }
      return textoDeError(e, t);
    },
    [t]
  );

  const enviar = useCallback(
    async (contenido: string, accion?: ApiAccionAsistente) => {
      const limpio = contenido.trim().slice(0, MAX_CARACTERES);
      if (!limpio || enCurso.current) return;
      enCurso.current = true;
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
        setModoPrueba(r.modoPrueba);
        setMensajes((m) => [...m, r.mensaje]);
      } catch (e) {
        /* El mensaje no llegó: se quita y el texto vuelve al campo (si no
           se ha escrito otro mientras tanto). Los botones de las tarjetas
           vuelven a estar activos para tocarlos otra vez. */
        setMensajes((m) => m.filter((x) => x.id !== provisional.id));
        if (!accion) setTexto((actual) => (actual.trim() ? actual : limpio));
        toast(avisoDeFallo(e), "error");
      } finally {
        enCurso.current = false;
        setEnviando(false);
        campo.current?.focus({ preventScroll: true });
      }
    },
    [avisoDeFallo, conversacionId, toast]
  );

  const reiniciar = async () => {
    try {
      await AsistenteApi.nueva();
      setConversacionId(null);
      setMensajes([]);
      toast(t("asistente.reiniciado"), "success");
    } catch (e) {
      toast(textoDeError(e, t), "error");
    }
  };

  const vacio = mensajes.length === 0;
  const estado = SITUACION[situacion];

  return (
    <div className={styles.chat}>
      <div className={styles.cabecera}>
        <span className={styles.avatar} aria-hidden />
        <div className={styles.identidad}>
          <b>{nombre}</b>
          <span className={styles.lineaEstado}>
            <span className={`${styles.estado} ${estado.clase}`}>
              {situacion === "sin_proveedor" ? <Icon name="key" aria-hidden /> : <span className={styles.punto} aria-hidden />}
              {t(estado.clave)}
            </span>
            {modoPrueba && <span className={styles.pildoraPrueba}>{t("asistente.modoPrueba")}</span>}
          </span>
        </div>
        <IconButton
          type="button"
          className={styles.reiniciar}
          onClick={() => void reiniciar()}
          aria-label={t("asistente.reiniciar")}
          title={t("asistente.reiniciar")}
          disabled={enviando}
        >
          <Icon name="refresh" />
        </IconButton>
      </div>

      <div className={styles.mensajes} ref={lista} aria-live="polite">
        {vacio && (
          <div className={`${styles.fila} ${styles.filaAsistente}`}>
            <div className={`${styles.burbuja} ${styles.burbujaAsistente}`}>{saludo}</div>
            {sugerencias.length > 0 && (
              <div className={styles.sugerencias}>
                {sugerencias.map((s, i) => (
                  <button key={i} type="button" className={styles.sugerencia} onClick={() => void enviar(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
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
