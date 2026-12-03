/* ============================================================
   reporteDianPdf — reporte de facturas electrónicas (jsPDF)
   Un resumen arriba (grupos, facturas, total) y, por cada grupo
   enviado a la DIAN, su cabecera y la tabla de sus facturas.
============================================================ */
import type { ApiEnvioDian } from "@/api/types";

const NAVY: [number, number, number] = [27, 37, 89];
const TEAL: [number, number, number] = [5, 184, 154];
const SLATE: [number, number, number] = [131, 146, 171];
const BORDE: [number, number, number] = [222, 230, 241];
const FONDO: [number, number, number] = [244, 248, 252];

export interface TextosReporteDian {
  titulo: string;
  periodo: string;
  grupos: string;
  facturas: string;
  total: string;
  grupo: (codigo: string) => string;
  enviadoEl: (fecha: string) => string;
  estado: (e: string) => string;
  colFactura: string;
  colCliente: string;
  colNit: string;
  colFecha: string;
  colValor: string;
  consumidorFinal: string;
  generado: string;
}

export async function descargarReporteDian(
  grupos: ApiEnvioDian[],
  textos: TextosReporteDian,
  fmt: { moneda: (n: number) => string; fecha: (iso: string) => string; fechaHora: (iso: string) => string },
  negocio?: string,
) {
  const jsPDF = (await import("jspdf")).default;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;
  let y = M;

  const saltoSi = (alto: number) => {
    if (y + alto > H - 16) { doc.addPage(); y = M; }
  };

  /* Cabecera */
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, W, 4, "F");
  y += 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(...NAVY);
  doc.text(textos.titulo, M, y);
  y += 6.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...SLATE);
  doc.text([negocio, textos.periodo].filter(Boolean).join("  ·  "), M, y);
  y += 9;

  /* Resumen */
  const nFacturas = grupos.reduce((s, g) => s + g.facturas.length, 0);
  const total = grupos.reduce((s, g) => s + g.total, 0);
  const cajas = [
    [textos.grupos, String(grupos.length)],
    [textos.facturas, String(nFacturas)],
    [textos.total, fmt.moneda(total)],
  ];
  const anchoCaja = (W - M * 2 - 8) / 3;
  cajas.forEach(([label, valor], i) => {
    const x = M + i * (anchoCaja + 4);
    doc.setFillColor(...FONDO);
    doc.setDrawColor(...BORDE);
    doc.roundedRect(x, y, anchoCaja, 18, 2.5, 2.5, "FD");
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    doc.text(label, x + 4, y + 6.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...NAVY);
    doc.text(valor, x + 4, y + 14);
    doc.setFont("helvetica", "normal");
  });
  y += 26;

  /* Columnas de la tabla de facturas */
  const cols = [
    { t: textos.colFactura, x: M + 3 },
    { t: textos.colCliente, x: M + 30 },
    { t: textos.colNit, x: M + 92 },
    { t: textos.colFecha, x: M + 128 },
    { t: textos.colValor, x: W - M - 3, derecha: true },
  ];

  for (const g of grupos) {
    saltoSi(28);
    /* Cabecera del grupo */
    doc.setFillColor(...TEAL);
    doc.roundedRect(M, y, W - M * 2, 11, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text(textos.grupo(g.codigo), M + 4, y + 7.2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const derecha = `${textos.estado(g.estado)}  ·  ${g.facturas.length} ${textos.facturas.toLowerCase()}  ·  ${fmt.moneda(g.total)}`;
    doc.text(derecha, W - M - 4, y + 7.2, { align: "right" });
    y += 14;
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    doc.text(textos.enviadoEl(fmt.fechaHora(g.createdAt)) + (g.empresaNombre ? `  ·  ${g.empresaNombre}` : ""), M + 3, y);
    y += 5;

    /* Encabezado de columnas */
    doc.setFillColor(...FONDO);
    doc.rect(M, y, W - M * 2, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...NAVY);
    for (const c of cols) doc.text(c.t, c.x, y + 4.8, c.derecha ? { align: "right" } : undefined);
    doc.setFont("helvetica", "normal");
    y += 7;

    for (const f of g.facturas) {
      saltoSi(8);
      const fila = [
        f.numeroFactura != null ? `F-${String(f.numeroFactura).padStart(6, "0")}` : `#${f.paymentId}`,
        (f.cliente || "—").slice(0, 34),
        textos.consumidorFinal,
        fmt.fecha(f.fecha),
        fmt.moneda(f.valor),
      ];
      doc.setTextColor(...NAVY);
      cols.forEach((c, i) => doc.text(fila[i], c.x, y + 5, c.derecha ? { align: "right" } : undefined));
      doc.setDrawColor(...BORDE);
      doc.line(M, y + 7.5, W - M, y + 7.5);
      y += 7.5;
    }
    y += 7;
  }

  /* Pie con la fecha de generación en cada página */
  const paginas = doc.internal.pages.length - 1;
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(...SLATE);
    doc.text(textos.generado, M, H - 8);
    doc.text(`${p} / ${paginas}`, W - M, H - 8, { align: "right" });
  }

  doc.save(`facturas-electronicas-${new Date().toISOString().slice(0, 10)}.pdf`);
}
