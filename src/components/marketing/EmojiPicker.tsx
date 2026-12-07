"use client";
/* ============================================================
   EmojiPicker — selector de emojis del editor de campañas
   ------------------------------------------------------------
   Pestañas por tema (caras, amor, fiesta, gestos, belleza,
   naturaleza), búsqueda por palabra en español o inglés y los
   recientes del navegador. «Ver más emojis» abre la cuadrícula
   completa de la pestaña. Se cierra con Escape o al pulsar fuera.
============================================================ */
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useI18n } from "@/i18n";
import Icon from "@/components/ui/Icon";
import styles from "./EditorMensaje.module.css";

type Emoji = [string, string];
const CATEGORIAS: { id: string; icono: string; emojis: Emoji[] }[] = [
  { id: "caras", icono: "😀", emojis: [
    ["😀", "sonrisa feliz smile"], ["😃", "sonrisa feliz"], ["😄", "risa feliz"], ["😁", "sonrisa dientes"], ["😆", "risa"], ["😅", "risa sudor"],
    ["😂", "llorar risa jaja"], ["🤣", "carcajada"], ["😊", "sonrojo feliz"], ["😇", "angel"], ["🙂", "sonrisa leve"], ["😉", "guiño wink"],
    ["😍", "enamorado amor love"], ["🥰", "amor corazones"], ["😘", "beso kiss"], ["😋", "rico delicioso"], ["😎", "gafas cool"], ["🤩", "estrella wow"],
    ["🥳", "fiesta celebrar party"], ["😏", "picaro"], ["🤗", "abrazo hug"], ["🤭", "risita"], ["🤔", "pensar think"], ["😌", "relajado calma"],
    ["😴", "dormir sueño"], ["🤤", "antojo"], ["😮", "sorpresa wow"], ["😲", "asombro"], ["🥺", "por favor ruego"], ["😢", "triste llorar"],
    ["😭", "llanto"], ["😤", "orgullo"], ["😱", "miedo grito"], ["🙃", "al reves"], ["🤫", "silencio secreto"], ["🫶", "corazon manos"],
  ] },
  { id: "amor", icono: "❤️", emojis: [
    ["❤️", "corazon rojo amor love heart"], ["🧡", "corazon naranja"], ["💛", "corazon amarillo"], ["💚", "corazon verde"], ["💙", "corazon azul"], ["💜", "corazon morado"],
    ["🤍", "corazon blanco"], ["🖤", "corazon negro"], ["🤎", "corazon marron"], ["💖", "corazon brillante"], ["💗", "corazon creciente"], ["💓", "latido"],
    ["💕", "dos corazones"], ["💞", "corazones girando"], ["💘", "flecha cupido"], ["💝", "corazon regalo"], ["❣️", "exclamacion corazon"], ["💌", "carta amor"],
    ["💋", "beso labios"], ["😻", "gato enamorado"], ["🌹", "rosa flor"], ["💐", "ramo flores"], ["💍", "anillo"], ["🫂", "abrazo"],
  ] },
  { id: "fiesta", icono: "🎉", emojis: [
    ["🎉", "fiesta confeti celebrar party"], ["🎊", "confeti"], ["🎈", "globo"], ["🎁", "regalo gift"], ["🎂", "pastel cumpleaños cake"], ["🍰", "tarta"],
    ["🧁", "cupcake"], ["🥂", "brindis copas"], ["🍾", "champan"], ["🎄", "navidad arbol christmas"], ["🎅", "papa noel"], ["⭐", "estrella star"],
    ["🌟", "estrella brillante"], ["✨", "brillos chispas sparkles"], ["🔥", "fuego hot oferta"], ["💥", "explosion"], ["🏷️", "etiqueta precio"], ["💸", "dinero descuento"],
    ["🛍️", "compras bolsas shopping"], ["🎀", "lazo"], ["🏆", "trofeo premio"], ["🥇", "medalla oro"], ["📣", "megafono anuncio"], ["🚀", "cohete lanzamiento novedad"],
    ["📅", "calendario fecha"], ["⏰", "reloj alarma"], ["⌛", "tiempo"], ["📌", "chincheta"], ["✅", "check hecho"], ["❗", "importante"],
  ] },
  { id: "gestos", icono: "👍", emojis: [
    ["👍", "pulgar arriba ok like"], ["👎", "pulgar abajo"], ["👏", "aplausos"], ["🙌", "manos arriba"], ["🙏", "gracias por favor rezar"], ["🤝", "acuerdo trato"],
    ["👋", "hola saludo wave"], ["✌️", "paz victoria"], ["🤞", "suerte dedos cruzados"], ["🤙", "llamame"], ["👌", "perfecto ok"], ["🫰", "chasquido"],
    ["💪", "fuerza musculo"], ["👉", "señalar derecha aqui"], ["👈", "señalar izquierda"], ["👇", "abajo"], ["☝️", "arriba uno"], ["🫵", "tu"],
    ["✍️", "escribir"], ["💅", "uñas manicura nails"], ["🤳", "selfie"], ["👀", "ojos mirar"], ["🧠", "cerebro"], ["🫡", "saludo"],
  ] },
  { id: "belleza", icono: "💅", emojis: [
    ["💅", "uñas manicura esmalte nails"], ["💇‍♀️", "corte pelo peluqueria mujer"], ["💇‍♂️", "corte pelo barberia hombre"], ["💆‍♀️", "masaje facial spa"], ["💆‍♂️", "masaje"], ["💄", "labial maquillaje"],
    ["💋", "labios"], ["🪞", "espejo"], ["🧴", "crema locion"], ["🧼", "jabon"], ["🛁", "bañera spa"], ["🧖‍♀️", "sauna spa vapor"],
    ["✂️", "tijeras corte"], ["🪒", "navaja afeitar barba"], ["💈", "barberia"], ["👑", "corona reina"], ["💎", "diamante premium"], ["👗", "vestido moda"],
    ["👠", "tacones"], ["👜", "bolso"], ["🕶️", "gafas sol"], ["🌸", "flor cerezo"], ["🌺", "flor hibisco"], ["🪷", "loto"],
    ["🧘‍♀️", "yoga meditacion"], ["🦷", "diente dental"], ["👁️", "ojo pestañas"], ["🫧", "burbujas limpieza"], ["🌿", "hoja natural"], ["🍃", "hojas fresco"],
  ] },
  { id: "naturaleza", icono: "🌸", emojis: [
    ["☀️", "sol verano"], ["🌤️", "sol nubes"], ["🌈", "arcoiris"], ["⛄", "muñeco nieve invierno"], ["❄️", "copo nieve"], ["🍂", "otoño hoja"],
    ["🌷", "tulipan primavera"], ["🌻", "girasol"], ["🌼", "flor"], ["🌵", "cactus"], ["🌴", "palmera playa"], ["🌊", "ola mar"],
    ["🍓", "fresa"], ["🍒", "cereza"], ["🍋", "limon"], ["🥑", "aguacate"], ["☕", "cafe"], ["🍵", "te"],
    ["🐶", "perro"], ["🐱", "gato"], ["🦋", "mariposa"], ["🐝", "abeja"], ["🌙", "luna noche"], ["⭐", "estrella"],
  ] },
];

const CLAVE_RECIENTES = "bookmy-emojis-recientes";
const leerRecientes = (): string[] => {
  try { const r = JSON.parse(localStorage.getItem(CLAVE_RECIENTES) || "[]"); return Array.isArray(r) ? r.slice(0, 18) : []; } catch { return []; }
};
const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function EmojiPicker({ onElegir, onCerrar }: { onElegir: (e: string) => void; onCerrar: () => void }) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [cat, setCat] = useState("caras");
  const [q, setQ] = useState("");
  const [todos, setTodos] = useState(false);
  const [recientes, setRecientes] = useState<string[]>([]);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => { setRecientes(leerRecientes()); }, []);
  useEffect(() => {
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) onCerrar(); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", tecla); };
  }, [onCerrar]);

  const lista = useMemo(() => {
    const term = sinTildes(q.trim());
    if (term) {
      const vistos = new Set<string>();
      return CATEGORIAS.flatMap((c) => c.emojis).filter(([e, k]) => sinTildes(k).includes(term) && !vistos.has(e) && vistos.add(e)).map(([e]) => e);
    }
    return (CATEGORIAS.find((c) => c.id === cat)?.emojis ?? []).map(([e]) => e);
  }, [cat, q]);

  const elegir = (e: string) => {
    const r = [e, ...recientes.filter((x) => x !== e)].slice(0, 18);
    setRecientes(r);
    try { localStorage.setItem(CLAVE_RECIENTES, JSON.stringify(r)); } catch { /* sin almacenamiento */ }
    onElegir(e);
  };

  const visibles = todos || q ? lista : lista.slice(0, 18);

  return (
    <motion.div
      ref={caja}
      className={styles.emojis}
      role="dialog"
      aria-label={t("editorMensaje.emojis")}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <div className={styles.emojiTabs} role="tablist">
        {CATEGORIAS.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id && !q}
            className={`${styles.emojiTab} ${cat === c.id && !q ? styles.emojiTabOn : ""}`}
            title={t(`editorMensaje.cat_${c.id}`)} aria-label={t(`editorMensaje.cat_${c.id}`)}
            onClick={() => { setCat(c.id); setQ(""); setTodos(false); }}>
            {c.icono}
          </button>
        ))}
      </div>
      <label className={styles.emojiBuscar}>
        <Icon name="search" width={14} height={14} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("editorMensaje.buscarEmoji")} />
      </label>
      {!q && recientes.length > 0 && (
        <>
          <span className={styles.emojiSeccion}>{t("editorMensaje.recientes")}</span>
          <div className={styles.emojiGrid}>
            {recientes.slice(0, 6).map((e) => (
              <button key={`r-${e}`} type="button" className={styles.emoji} onClick={() => elegir(e)} aria-label={e}>{e}</button>
            ))}
          </div>
        </>
      )}
      <div className={`${styles.emojiGrid} ${todos ? styles.emojiGridTodos : ""}`}>
        {visibles.map((e) => (
          <button key={e} type="button" className={styles.emoji} onClick={() => elegir(e)} aria-label={e}>{e}</button>
        ))}
        {visibles.length === 0 && <span className={styles.emojiVacio}>{t("editorMensaje.sinEmojis")}</span>}
      </div>
      {!q && lista.length > 18 && (
        <button type="button" className={styles.emojiMas} onClick={() => setTodos((v) => !v)}>
          {todos ? t("editorMensaje.verMenos") : t("editorMensaje.verMas")} {todos ? "↑" : "→"}
        </button>
      )}
    </motion.div>
  );
}
