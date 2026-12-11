/* ============================================================
   ContabilidadController — módulo de Bookmy Platino
   ------------------------------------------------------------
   Hoy: el centro documental (@Controller('contabilidad/documentos')).
   La lista se filtra y se pagina EN EL BACKEND, al revés que el resto
   del panel: un negocio acumula miles de papeles y no tiene sentido
   traerlos todos para recortarlos aquí.
============================================================ */
import { DocumentosApi } from "@/api/modules";
import type {
  ApiDocumentoContable,
  ApiDocumentosResumen,
  ApiTipoDocumentoContable,
  DocumentoDatosDto,
  DocumentosFiltro,
} from "@/api/types";

export type TipoDocumento = ApiTipoDocumentoContable;

/** En el orden en el que se ofrecen en los selectores. */
export const TIPOS_DOCUMENTO: readonly TipoDocumento[] = [
  "CONTRATO", "FACTURA_VENTA", "FACTURA_COMPRA", "COMPROBANTE",
  "EXTRACTO", "IMPUESTO", "NOMINA", "OTRO",
];

/** Lo mismo que valida el backend (archivo-documento.ts): se comprueba
    aquí antes para no subir 20 MB y enterarse después. */
export const EXTENSIONES_DOCUMENTO = [
  ".pdf", ".jpg", ".jpeg", ".png", ".webp", ".doc", ".docx",
  ".xls", ".xlsx", ".csv", ".xml", ".txt", ".zip",
] as const;
export const DOCUMENTO_MAX_BYTES = 20 * 1024 * 1024;
export const MAX_ETIQUETAS = 10;

export type EstadoVencimiento = "VENCIDO" | "PRONTO" | null;

export interface Documento {
  id: number;
  tipo: TipoDocumento;
  titulo: string;
  notas: string;
  tercero: string;
  numero: string;
  importe: number | null;
  /** AAAA-MM-DD o "" */
  fechaDocumento: string;
  venceEl: string;
  etiquetas: string[];
  archivoNombre: string;
  mimeType: string;
  tamano: number;
  enPapelera: boolean;
  /** AAAA-MM-DD */
  subidoEl: string;
  subidoPor: string;
}

/** Lo que rellena el formulario, tal cual lo escribe la persona. */
export interface DocumentoFormulario {
  titulo: string;
  tipo: TipoDocumento;
  tercero: string;
  numero: string;
  importe: string;
  fechaDocumento: string;
  venceEl: string;
  etiquetas: string;
  notas: string;
}

const soloFecha = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

const mapDocumento = (d: ApiDocumentoContable): Documento => ({
  id: d.id,
  tipo: d.tipo,
  titulo: d.titulo,
  notas: d.notas ?? "",
  tercero: d.tercero ?? "",
  numero: d.numero ?? "",
  importe: d.importe,
  fechaDocumento: soloFecha(d.fechaDocumento),
  venceEl: soloFecha(d.venceEl),
  etiquetas: d.etiquetas ?? [],
  archivoNombre: d.archivoNombre,
  mimeType: d.mimeType,
  tamano: d.tamano,
  enPapelera: !!d.eliminadoEn,
  subidoEl: soloFecha(d.createdAt),
  subidoPor: d.subidoPor?.email ?? "",
});

/** "alquiler, 2026 , Alquiler" → ["alquiler", "2026"] */
export function etiquetasDeTexto(texto: string): string[] {
  const limpias = texto.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return [...new Set(limpias)];
}

/** 1536 → "1,5 KB". Los decimales, con la coma o el punto del idioma. */
export function fmtTamano(bytes: number, locale = "es"): string {
  const unidades = ["B", "KB", "MB", "GB", "TB"];
  let valor = Math.max(0, bytes);
  let i = 0;
  while (valor >= 1024 && i < unidades.length - 1) { valor /= 1024; i++; }
  const decimales = i === 0 || valor >= 100 ? 0 : 1;
  return `${valor.toLocaleString(locale, { maximumFractionDigits: decimales })} ${unidades[i]}`;
}

/**
 * ¿Vencido, a punto de vencer, o ninguna de las dos?
 * @param dias Margen de «vence pronto»; lo manda el backend en el resumen.
 */
export function estadoVencimiento(venceEl: string, dias = 30, hoy = new Date()): EstadoVencimiento {
  if (!venceEl) return null;
  const hoyTxt = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()));
  const vence = new Date(`${venceEl}T00:00:00Z`);
  const faltan = Math.round((vence.getTime() - hoyTxt.getTime()) / 86_400_000);
  if (faltan < 0) return "VENCIDO";
  return faltan <= dias ? "PRONTO" : null;
}

/** Extensión en minúsculas con punto, o "" si no tiene. */
export const extensionDe = (nombre: string) => {
  const i = nombre.lastIndexOf(".");
  return i > 0 ? nombre.slice(i).toLowerCase() : "";
};

/** Se puede enseñar dentro del panel sin descargarlo. */
export const sePuedeVer = (d: Pick<Documento, "mimeType">) =>
  d.mimeType === "application/pdf" || d.mimeType.startsWith("image/");

/** Por qué no se puede subir este archivo, como clave del diccionario; null si vale. */
export function problemaDeArchivo(file: File): "errTipo" | "errPeso" | "errVacio" | null {
  if (!(EXTENSIONES_DOCUMENTO as readonly string[]).includes(extensionDe(file.name))) return "errTipo";
  if (file.size === 0) return "errVacio";
  if (file.size > DOCUMENTO_MAX_BYTES) return "errPeso";
  return null;
}

/** El formulario como lo espera el PATCH: lo vacío se manda como null para borrarlo. */
function datosDe(f: DocumentoFormulario): DocumentoDatosDto {
  return {
    titulo: f.titulo.trim(),
    tipo: f.tipo,
    tercero: f.tercero.trim() || null,
    numero: f.numero.trim() || null,
    importe: f.importe.trim() === "" ? null : Number(f.importe),
    fechaDocumento: f.fechaDocumento || null,
    venceEl: f.venceEl || null,
    etiquetas: etiquetasDeTexto(f.etiquetas),
    notas: f.notas.trim() || null,
  };
}

export interface PaginaDocumentos {
  items: Documento[];
  total: number;
  pagina: number;
  limite: number;
}

export const PAGINA_VACIA: PaginaDocumentos = { items: [], total: 0, pagina: 1, limite: 20 };

export const DocumentosController = {
  async listar(filtro: DocumentosFiltro): Promise<PaginaDocumentos> {
    const r = await DocumentosApi.listar(filtro);
    return { items: r.items.map(mapDocumento), total: r.total, pagina: r.pagina, limite: r.limite };
  },

  resumen: (empresaId?: number): Promise<ApiDocumentosResumen> => DocumentosApi.resumen(empresaId),

  /** Sube el archivo con sus datos. `empresaId` solo lo manda el superadmin. */
  async subir(archivo: File, f: DocumentoFormulario, empresaId?: number): Promise<Documento> {
    const form = new FormData();
    form.append("archivo", archivo);
    form.append("titulo", f.titulo.trim());
    form.append("tipo", f.tipo);
    /* En multipart todo es texto: lo vacío no se manda, y el backend lo
       trata como «no vino». */
    const opcionales: Record<string, string> = {
      tercero: f.tercero.trim(),
      numero: f.numero.trim(),
      importe: f.importe.trim(),
      fechaDocumento: f.fechaDocumento,
      venceEl: f.venceEl,
      etiquetas: etiquetasDeTexto(f.etiquetas).join(","),
      notas: f.notas.trim(),
    };
    for (const [clave, valor] of Object.entries(opcionales)) {
      if (valor) form.append(clave, valor);
    }
    if (empresaId) form.append("empresaId", String(empresaId));
    return mapDocumento(await DocumentosApi.subir(form));
  },

  async actualizar(id: number, f: DocumentoFormulario): Promise<Documento> {
    return mapDocumento(await DocumentosApi.actualizar(id, datosDe(f)));
  },

  aPapelera: (id: number) => DocumentosApi.aPapelera(id),
  restaurar: (id: number) => DocumentosApi.restaurar(id),
  eliminarDefinitivo: (id: number) => DocumentosApi.eliminarDefinitivo(id),

  /** El archivo como blob (con sesión): para verlo dentro del panel. */
  async contenido(d: Pick<Documento, "id">): Promise<Blob> {
    return (await DocumentosApi.archivo(d.id)).blob;
  },

  /** Lo descarga con el nombre con el que se subió. */
  async descargar(d: Pick<Documento, "id" | "archivoNombre">): Promise<void> {
    const { blob } = await DocumentosApi.archivo(d.id);
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = d.archivoNombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    /* Con margen: revocarla en el acto cancela la descarga en Safari. */
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
