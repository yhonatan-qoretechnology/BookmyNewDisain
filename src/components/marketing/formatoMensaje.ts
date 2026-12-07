/* ============================================================
   Formato del mensaje de las campañas (panel)
   ------------------------------------------------------------
   Mismas marcas que el backend (src/data/marketing/formato-mensaje.ts):
     *negrita*  _cursiva_  ~tachado~  # Título  - lista  1. lista
     > cita     [texto](https://…)
   · aHtml / aHtmlWhatsapp: vista previa (se escapa TODO antes de
     aplicar las marcas: seguro para dangerouslySetInnerHTML).
   · aHtmlEditor: lo que pinta el editor al cargar una plantilla.
   · deDom: lo que escribió la persona en el editor → texto con marcas.
============================================================ */

const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const ENLACE_MD = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]{1,500})\)/g;
const URL_SUELTA = /\bhttps?:\/\/[^\s<]{1,500}/g;

function enLinea(esc: string, enlaces: "html" | "wa" | "editor"): string {
  const guardados: string[] = [];
  const guardar = (h: string) => `\u0000${guardados.push(h) - 1}\u0000`;
  let s = esc.replace(ENLACE_MD, (_m, texto: string, url: string) =>
    guardar(enlaces === "wa" ? `${texto}: <u>${url}</u>` : `<a href="${url}" target="_blank" rel="noopener noreferrer">${texto}</a>`),
  );
  if (enlaces !== "editor") s = s.replace(URL_SUELTA, (url) => guardar(enlaces === "wa" ? `<u>${url}</u>` : `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`));
  s = s
    .replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?!\w)/g, "$1<strong>$2</strong>")
    .replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, "$1<em>$2</em>")
    .replace(/(^|[^\w~])~(?=\S)([^~\n]*?\S)~(?!\w)/g, "$1<s>$2</s>");
  return s.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => guardados[Number(i)]);
}

type Bloque =
  | { tipo: "p"; lineas: string[] }
  | { tipo: "h"; texto: string }
  | { tipo: "ul" | "ol"; items: string[] }
  | { tipo: "cita"; lineas: string[] };

function bloques(texto: string, juntarParrafos = true): Bloque[] {
  const out: Bloque[] = [];
  for (const cruda of texto.replace(/\r\n?/g, "\n").split("\n")) {
    const linea = cruda.trimEnd();
    const ult = out[out.length - 1];
    if (!linea.trim()) { out.push({ tipo: "p", lineas: [] }); continue; }
    let m: RegExpMatchArray | null;
    if ((m = linea.match(/^#{1,3}\s+(.*)$/))) out.push({ tipo: "h", texto: m[1] });
    else if ((m = linea.match(/^\s*[-•]\s+(.*)$/))) {
      if (ult?.tipo === "ul") ult.items.push(m[1]); else out.push({ tipo: "ul", items: [m[1]] });
    } else if ((m = linea.match(/^\s*\d+[.)]\s+(.*)$/))) {
      if (ult?.tipo === "ol") ult.items.push(m[1]); else out.push({ tipo: "ol", items: [m[1]] });
    } else if ((m = linea.match(/^>\s?(.*)$/))) {
      if (ult?.tipo === "cita") ult.lineas.push(m[1]); else out.push({ tipo: "cita", lineas: [m[1]] });
    } else if (juntarParrafos && ult?.tipo === "p" && ult.lineas.length) ult.lineas.push(linea);
    else out.push({ tipo: "p", lineas: [linea] });
  }
  return out;
}

/** Vista previa del correo (HTML seguro). */
export function aHtml(texto: string): string {
  const l = (s: string) => enLinea(escapar(s), "html");
  return bloques(texto)
    .filter((b) => b.tipo !== "p" || b.lineas.length)
    .map((b) => {
      if (b.tipo === "h") return `<h2>${l(b.texto)}</h2>`;
      if (b.tipo === "ul" || b.tipo === "ol") return `<${b.tipo}>${b.items.map((i) => `<li>${l(i)}</li>`).join("")}</${b.tipo}>`;
      if (b.tipo === "cita") return `<blockquote>${b.lineas.map(l).join("<br>")}</blockquote>`;
      return `<p>${(b as { lineas: string[] }).lineas.map(l).join("<br>")}</p>`;
    })
    .join("");
}

/** Vista previa de WhatsApp: negrita/cursiva/tachado, listas como texto. */
export function aHtmlWhatsapp(texto: string): string {
  return texto
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((linea) => {
      const h = linea.match(/^#{1,3}\s+(.*)$/);
      if (h) return `<strong>${enLinea(escapar(h[1].replace(/\*/g, "")), "wa")}</strong>`;
      const c = linea.match(/^>\s?(.*)$/);
      if (c) return `<span class="wa-cita">${enLinea(escapar(c[1]), "wa")}</span>`;
      return enLinea(escapar(linea), "wa");
    })
    .join("<br>");
}

/** Lo que pinta el editor: una línea = un bloque, para editar con cursor. */
export function aHtmlEditor(texto: string): string {
  const l = (s: string) => enLinea(escapar(s), "editor") || "<br>";
  const html = bloques(texto, false)
    .map((b) => {
      if (b.tipo === "h") return `<h2>${l(b.texto)}</h2>`;
      if (b.tipo === "ul" || b.tipo === "ol") return `<${b.tipo}>${b.items.map((i) => `<li>${l(i)}</li>`).join("")}</${b.tipo}>`;
      if (b.tipo === "cita") return `<blockquote>${b.lineas.map(l).join("<br>")}</blockquote>`;
      const ls = (b as { lineas: string[] }).lineas;
      return `<div>${ls.length ? l(ls[0]) : "<br>"}</div>`;
    })
    .join("");
  return html || "<div><br></div>";
}

/** Texto plano (lista de campañas). */
export function aPlano(texto: string): string {
  return texto.replace(ENLACE_MD, "$1").replace(/^#{1,3}\s+/gm, "").replace(/^>\s?/gm, "").replace(/[*_~]/g, "");
}

/* ── Editor (DOM) → texto con marcas ── */
const BLOQUES = new Set(["DIV", "P", "H1", "H2", "H3", "H4", "UL", "OL", "LI", "BLOCKQUOTE", "PRE"]);

function enLineaDom(n: Node): string {
  if (n.nodeType === Node.TEXT_NODE) return (n.textContent || "").replace(/ /g, " ");
  if (!(n instanceof HTMLElement)) return "";
  if (n.tagName === "BR") return "\n";
  const dentro = Array.from(n.childNodes).map(enLineaDom).join("");
  const envolver = (marca: string) => {
    const t = dentro;
    const m = t.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return m && m[2] ? `${m[1]}${marca}${m[2]}${marca}${m[3]}` : t;
  };
  const peso = n.style?.fontWeight;
  switch (n.tagName) {
    case "B": case "STRONG": return envolver("*");
    case "I": case "EM": return envolver("_");
    case "S": case "STRIKE": case "DEL": return envolver("~");
    case "A": {
      const href = n.getAttribute("href") || "";
      return /^https?:\/\//.test(href) && dentro.trim() ? `[${dentro.trim()}](${href})` : dentro;
    }
    default:
      if (peso === "bold" || Number(peso) >= 600) return envolver("*");
      if (n.style?.fontStyle === "italic") return envolver("_");
      return dentro;
  }
}

export function deDom(raiz: HTMLElement): string {
  const lineas: string[] = [];
  let enCurso = "";
  const cortar = () => { lineas.push(...enCurso.split("\n")); enCurso = ""; };
  const visitar = (n: Node, prefijo = "") => {
    if (n instanceof HTMLElement && BLOQUES.has(n.tagName)) {
      if (enCurso) cortar();
      const tag = n.tagName;
      if (tag === "UL" || tag === "OL") {
        let k = 1;
        for (const li of Array.from(n.children)) {
          const txt = Array.from(li.childNodes).map(enLineaDom).join("").replace(/\n+/g, " ").trim();
          lineas.push(`${tag === "UL" ? "-" : `${k++}.`} ${txt}`);
        }
        return;
      }
      if (tag === "BLOCKQUOTE") {
        const txt = Array.from(n.childNodes).map((c) => (c instanceof HTMLElement && BLOQUES.has(c.tagName) ? `${enLineaDom(c)}\n` : enLineaDom(c))).join("");
        txt.replace(/\n+$/, "").split("\n").forEach((x) => lineas.push(`> ${x}`));
        return;
      }
      if (/^H[1-4]$/.test(tag)) { lineas.push(`# ${Array.from(n.childNodes).map(enLineaDom).join("").replace(/\n+/g, " ").trim()}`); return; }
      const hijosBloque = Array.from(n.childNodes).some((c) => c instanceof HTMLElement && BLOQUES.has(c.tagName));
      if (hijosBloque) { n.childNodes.forEach((c) => visitar(c, prefijo)); if (enCurso) cortar(); return; }
      const txt = Array.from(n.childNodes).map(enLineaDom).join("");
      /* <div><br></div> es una línea vacía */
      lineas.push(...(txt === "\n" ? [""] : txt.replace(/\n$/, "").split("\n")));
      return;
    }
    enCurso += enLineaDom(n);
  };
  raiz.childNodes.forEach((c) => visitar(c));
  if (enCurso) cortar();
  return lineas.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\s+$/g, "");
}
