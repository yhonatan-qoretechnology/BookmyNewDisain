"use client";
/* ============================================================
   EditorMensaje — editor del mensaje de las campañas
   ------------------------------------------------------------
   Se escribe con formato a la vista (negrita, cursiva, tachado,
   títulos, listas, cita y enlaces) y emojis, pero lo que se
   guarda es TEXTO con las marcas de WhatsApp (ver formatoMensaje):
   así sirve igual para WhatsApp y el backend lo convierte a HTML
   seguro para el correo. Al pegar entra solo texto.
   · insertar(texto): para las variables {{nombre}}…, en el cursor.
============================================================ */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useI18n } from "@/i18n";
import Icon from "@/components/ui/Icon";
import EmojiPicker from "./EmojiPicker";
import { aHtmlEditor, deDom } from "./formatoMensaje";
import styles from "./EditorMensaje.module.css";

export interface EditorMensajeHandle {
  insertar: (texto: string) => void;
}

interface Props {
  id?: string;
  valor: string;
  onCambio: (texto: string) => void;
  placeholder?: string;
  /** El correo admite títulos; WhatsApp los convierte en negrita */
  conTitulos?: boolean;
  /** Botón de imagen de la barra: abre el selector de imágenes adjuntas */
  onImagen?: () => void;
  imagenDeshabilitada?: boolean;
}

type Formato = { b: boolean; i: boolean; s: boolean; ul: boolean; ol: boolean; cita: boolean; bloque: "p" | "h" };
const SIN_FORMATO: Formato = { b: false, i: false, s: false, ul: false, ol: false, cita: false, bloque: "p" };

const EditorMensaje = forwardRef<EditorMensajeHandle, Props>(function EditorMensaje(
  { id, valor, onCambio, placeholder, conTitulos = true, onImagen, imagenDeshabilitada },
  ref,
) {
  const { t } = useI18n();
  const caja = useRef<HTMLDivElement>(null);
  const ultimo = useRef<string | null>(null);
  const rango = useRef<Range | null>(null);
  const [formato, setFormato] = useState<Formato>(SIN_FORMATO);
  const [emojis, setEmojis] = useState(false);
  const [mas, setMas] = useState(false);
  const [enlace, setEnlace] = useState<{ url: string; texto: string } | null>(null);
  const [vacio, setVacio] = useState(!valor);

  /* Lo que llega de fuera (plantilla, borrador) se pinta; lo que sale de aquí, no */
  useEffect(() => {
    if (!caja.current || valor === ultimo.current) return;
    caja.current.innerHTML = aHtmlEditor(valor);
    ultimo.current = valor;
    setVacio(!valor);
  }, [valor]);

  const emitir = () => {
    if (!caja.current) return;
    const texto = deDom(caja.current);
    ultimo.current = texto;
    setVacio(!texto);
    onCambio(texto);
  };

  const guardarRango = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && caja.current?.contains(sel.anchorNode)) rango.current = sel.getRangeAt(0).cloneRange();
    leerFormato();
  };
  const recuperarRango = () => {
    const el = caja.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (rango.current && sel) { sel.removeAllRanges(); sel.addRange(rango.current); }
    else if (sel) { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
  };
  const leerFormato = () => {
    try {
      const sel = window.getSelection();
      const nodo = sel?.anchorNode instanceof HTMLElement ? sel.anchorNode : sel?.anchorNode?.parentElement;
      if (!nodo || !caja.current?.contains(nodo)) return;
      setFormato({
        b: document.queryCommandState("bold"),
        i: document.queryCommandState("italic"),
        s: document.queryCommandState("strikeThrough"),
        ul: document.queryCommandState("insertUnorderedList"),
        ol: document.queryCommandState("insertOrderedList"),
        cita: !!nodo.closest("blockquote"),
        bloque: nodo.closest("h1,h2,h3") ? "h" : "p",
      });
    } catch { /* navegador sin queryCommandState */ }
  };

  const cmd = (comando: string, arg?: string) => {
    recuperarRango();
    document.execCommand(comando, false, arg);
    guardarRango();
    emitir();
  };
  const bloque = (tag: "div" | "h2" | "blockquote") => {
    recuperarRango();
    const sel = window.getSelection();
    const nodo = sel?.anchorNode instanceof HTMLElement ? sel.anchorNode : sel?.anchorNode?.parentElement;
    const actual = nodo?.closest("h1,h2,h3,blockquote");
    const destino = actual && actual.tagName.toLowerCase() === tag ? "div" : tag;
    document.execCommand("formatBlock", false, `<${destino}>`);
    guardarRango();
    emitir();
  };

  const insertarTexto = (texto: string) => {
    recuperarRango();
    document.execCommand("insertText", false, texto);
    guardarRango();
    emitir();
  };
  useImperativeHandle(ref, () => ({ insertar: insertarTexto }));

  const abrirEnlace = () => {
    guardarRango();
    setEnlace({ url: "https://", texto: window.getSelection()?.toString() || "" });
    setMas(false);
    setEmojis(false);
  };
  const ponerEnlace = () => {
    if (!enlace) return;
    const url = enlace.url.trim();
    if (!/^https?:\/\/\S+\.\S+/.test(url)) return;
    recuperarRango();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) document.execCommand("createLink", false, url);
    else document.execCommand("insertHTML", false, `<a href="${url.replace(/"/g, "%22")}">${(enlace.texto || url).replace(/[<>&"]/g, "")}</a>&nbsp;`);
    setEnlace(null);
    guardarRango();
    emitir();
  };

  const Btn = ({ activo, titulo, onClick, children, disabled }: { activo?: boolean; titulo: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) => (
    <button
      type="button"
      className={`${styles.btn} ${activo ? styles.btnOn : ""}`}
      title={titulo}
      aria-label={titulo}
      aria-pressed={activo}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );

  return (
    <div className={styles.editor}>
      <div className={styles.barra} role="toolbar" aria-label={t("editorMensaje.barra")}>
        {conTitulos && (
          <label className={styles.bloqueSel}>
            <select
              value={formato.bloque}
              onMouseDown={guardarRango}
              onChange={(e) => bloque(e.target.value === "h" ? "h2" : "div")}
              aria-label={t("editorMensaje.estilo")}
            >
              <option value="p">{t("editorMensaje.parrafo")}</option>
              <option value="h">{t("editorMensaje.titulo")}</option>
            </select>
            <Icon name="chevron" width={13} height={13} />
          </label>
        )}
        <span className={styles.sep} />
        <Btn activo={formato.b} titulo={t("editorMensaje.negrita")} onClick={() => cmd("bold")}><b>B</b></Btn>
        <Btn activo={formato.i} titulo={t("editorMensaje.cursiva")} onClick={() => cmd("italic")}><i className={styles.serif}>I</i></Btn>
        <Btn activo={formato.s} titulo={t("editorMensaje.tachado")} onClick={() => cmd("strikeThrough")}><s>S</s></Btn>
        <span className={styles.sep} />
        <Btn activo={formato.ul} titulo={t("editorMensaje.vinetas")} onClick={() => cmd("insertUnorderedList")}>
          <svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11" /><circle className={styles.punto} cx="4.5" cy="6" r="1.2" /><circle className={styles.punto} cx="4.5" cy="12" r="1.2" /><circle className={styles.punto} cx="4.5" cy="18" r="1.2" /></svg>
        </Btn>
        <Btn activo={formato.ol} titulo={t("editorMensaje.numerada")} onClick={() => cmd("insertOrderedList")}>
          <svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10" /><path d="M4 4.5h1.5V9M4 9h3M3.8 14.5c.4-.6 1-.9 1.6-.9.9 0 1.5.6 1.5 1.3 0 1.2-3 2.1-3 3.6h3" /></svg>
        </Btn>
        <Btn activo={formato.cita} titulo={t("editorMensaje.cita")} onClick={() => bloque("blockquote")}>
          <svg viewBox="0 0 24 24"><path d="M5 17c0-4 1-7 5-9M14 17c0-4 1-7 5-9" /><path d="M5 17h4v-4H5zM14 17h4v-4h-4z" /></svg>
        </Btn>
        <span className={styles.sep} />
        <Btn titulo={t("editorMensaje.enlace")} onClick={abrirEnlace}>
          <svg viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" /></svg>
        </Btn>
        {onImagen && (
          <Btn titulo={t("editorMensaje.imagen")} onClick={onImagen} disabled={imagenDeshabilitada}><Icon name="image" width={17} height={17} /></Btn>
        )}
        <div className={styles.anclaEmoji}>
          <Btn activo={emojis} titulo={t("editorMensaje.emojis")} onClick={() => { guardarRango(); setEmojis((v) => !v); setMas(false); }}>
            <Icon name="smile" width={17} height={17} />
          </Btn>
          <AnimatePresence>
            {emojis && <EmojiPicker onElegir={(e) => insertarTexto(e)} onCerrar={() => setEmojis(false)} />}
          </AnimatePresence>
        </div>
        <div className={styles.anclaEmoji}>
          <Btn activo={mas} titulo={t("editorMensaje.mas")} onClick={() => { guardarRango(); setMas((v) => !v); setEmojis(false); }}>
            <Icon name="more" width={17} height={17} />
          </Btn>
          <AnimatePresence>
            {mas && (
              <motion.div className={styles.menuMas} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { cmd("removeFormat"); cmd("formatBlock", "<div>"); setMas(false); }}>
                  {t("editorMensaje.quitarFormato")}
                </button>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { cmd("unlink"); setMas(false); }}>
                  {t("editorMensaje.quitarEnlace")}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {enlace && (
          <motion.div className={styles.enlaceFila} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
            <input value={enlace.texto} onChange={(e) => setEnlace({ ...enlace, texto: e.target.value })} placeholder={t("editorMensaje.enlaceTexto")} />
            <input value={enlace.url} autoFocus onChange={(e) => setEnlace({ ...enlace, url: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ponerEnlace(); } if (e.key === "Escape") setEnlace(null); }}
              placeholder="https://" />
            <button type="button" className={styles.enlaceOk} onClick={ponerEnlace} disabled={!/^https?:\/\/\S+\.\S+/.test(enlace.url.trim())}>{t("editorMensaje.poner")}</button>
            <button type="button" className={styles.enlaceNo} onClick={() => setEnlace(null)} aria-label={t("common.cancel")}><Icon name="x" width={14} height={14} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.areaWrap}>
        <div
          id={id}
          ref={caja}
          className={styles.area}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={placeholder}
          onInput={emitir}
          onKeyUp={guardarRango}
          onMouseUp={guardarRango}
          onBlur={guardarRango}
          onFocus={leerFormato}
          onPaste={(e) => {
            e.preventDefault();
            document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
            emitir();
          }}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && ["b", "i"].includes(e.key.toLowerCase())) {
              e.preventDefault();
              cmd(e.key.toLowerCase() === "b" ? "bold" : "italic");
            }
          }}
        />
        {vacio && <span className={styles.placeholder} aria-hidden>{placeholder}</span>}
      </div>
    </div>
  );
});

export default EditorMensaje;
