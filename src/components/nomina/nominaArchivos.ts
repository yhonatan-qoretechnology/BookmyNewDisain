/* ============================================================
   nominaArchivos — recibo de nómina (PDF), reporte (PDF) y Excel
   El recibo sale de las líneas que calculó el servidor (detalle),
   así que coincide céntimo a céntimo con lo guardado.
============================================================ */
import type { ApiNominaEmpleado } from "@/api/types";

const NAVY: [number, number, number] = [27, 37, 89];
const TEAL: [number, number, number] = [5, 184, 154];
const SLATE: [number, number, number] = [131, 146, 171];
const BORDE: [number, number, number] = [222, 230, 241];
const FONDO: [number, number, number] = [244, 248, 252];

type T = (k: string, v?: Record<string, string | number>) => string;
type Fmt = (n: number, e: ApiNominaEmpleado) => string;

export async function descargarReciboNomina(e: ApiNominaEmpleado, t: T, fmt: Fmt, mesLargo: string) {
  const pago = e.pago;
  if (!pago) return;
  const jsPDF = (await import("jspdf")).default;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 18;
  let y = 0;

  doc.setFillColor(...TEAL);
  doc.rect(0, 0, W, 4, "F");
  y = 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...NAVY);
  doc.text(t("nomina.reciboTitulo"), M, y);
  doc.setFontSize(10);
  doc.text(pago.comprobante, W - M, y, { align: "right" });
  y += 7;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...SLATE);
  doc.text([e.empresaNombre, e.sedeNombre ? `${t("nomina.sede")}: ${e.sedeNombre}` : null].filter(Boolean).join("  ·  "), M, y);
  y += 10;

  /* Datos del empleado */
  doc.setFillColor(...FONDO);
  doc.setDrawColor(...BORDE);
  doc.roundedRect(M, y, W - M * 2, 24, 2.5, 2.5, "FD");
  const col = (label: string, valor: string, x: number, yy: number) => {
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    doc.text(label, x, yy);
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.setFont("helvetica", "bold");
    doc.text(valor, x, yy + 5);
    doc.setFont("helvetica", "normal");
  };
  col(t("nomina.colEmpleado"), e.nombre, M + 5, y + 8);
  col(t("nomina.periodo"), mesLargo, M + 75, y + 8);
  col(t("nomina.colCargo"), [e.cargo, e.departamento].filter(Boolean).join(" · ") || "—", M + 5, y + 18 - 1);
  col(t("nomina.colMetodo"), t(`nomina.met${pago.metodo}`), M + 75, y + 18 - 1);
  col(t("nomina.colEstado"), t(`nomina.est${pago.estado}`), M + 130, y + 8);
  y += 33;

  const tabla = (titulo: string, tipo: "DEVENGO" | "DEDUCCION", totalLabel: string, total: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...NAVY);
    doc.text(titulo, M, y);
    y += 3;
    doc.setDrawColor(...TEAL);
    doc.setLineWidth(0.6);
    doc.line(M, y, W - M, y);
    doc.setLineWidth(0.2);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    for (const l of pago.detalle.filter((x) => x.tipo === tipo)) {
      doc.setTextColor(...NAVY);
      doc.text(l.concepto, M + 2, y);
      if (l.base != null && l.pct != null) {
        doc.setTextColor(...SLATE);
        doc.text(`${l.pct} % × ${fmt(l.base, e)}`, M + 95, y);
      }
      doc.setTextColor(...NAVY);
      doc.text(fmt(l.valor, e), W - M - 2, y, { align: "right" });
      doc.setDrawColor(...BORDE);
      doc.line(M, y + 2.5, W - M, y + 2.5);
      y += 8;
    }
    doc.setFont("helvetica", "bold");
    doc.text(totalLabel, M + 2, y);
    doc.text(fmt(total, e), W - M - 2, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    y += 12;
  };
  tabla(t("nomina.devengos"), "DEVENGO", t("nomina.totalDevengado"), pago.devengado);
  if (pago.detalle.some((l) => l.tipo === "DEDUCCION")) tabla(t("nomina.deducciones"), "DEDUCCION", t("nomina.totalDeducciones"), pago.deducciones);

  /* Neto */
  doc.setFillColor(...TEAL);
  doc.roundedRect(M, y, W - M * 2, 16, 2.5, 2.5, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(t("nomina.netoPagar"), M + 6, y + 10.3);
  doc.setFontSize(15);
  doc.text(fmt(pago.neto, e), W - M - 6, y + 10.5, { align: "right" });
  y += 26;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  const regla = e.pais === "CO" ? t("nomina.reglaCO") : e.pais === "ES" ? t("nomina.reglaES") : t("nomina.reglaOtro");
  doc.text(doc.splitTextToSize(regla, W - M * 2), M, y);

  doc.save(`${pago.comprobante}-${e.nombre.replace(/\s+/g, "_")}.pdf`);
}

export async function descargarReporteNomina(lista: ApiNominaEmpleado[], t: T, fmt: Fmt, mesLargo: string, fechaCorta: (iso: string) => string) {
  const jsPDF = (await import("jspdf")).default;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  let y = 16;
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, W, 4, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...NAVY);
  doc.text(`${t("nomina.reporteTitulo")} · ${mesLargo}`, M, y);
  y += 8;

  const conPago = lista.filter((e) => e.pago);
  const ref = conPago[0] ?? lista[0];
  const total = conPago.reduce((s, e) => s + (e.pago?.neto ?? 0), 0);
  const pagados = conPago.filter((e) => e.pago?.estado === "PAGADO").length;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...SLATE);
  doc.text(`${t("nomina.empleados")}: ${lista.length}   ·   ${t("nomina.totalNomina")}: ${ref ? fmt(total, ref) : "—"}   ·   ${t("nomina.pagosRealizados")}: ${pagados}/${conPago.length}`, M, y);
  y += 8;

  const cols = [
    { t: t("nomina.colEmpleado"), x: M + 2 },
    { t: t("nomina.colDepartamento"), x: M + 62 },
    { t: t("nomina.colCargo"), x: M + 102 },
    { t: t("nomina.totalDevengado"), x: M + 172, der: true },
    { t: t("nomina.deducciones"), x: M + 200, der: true },
    { t: t("nomina.colSalario"), x: M + 228, der: true },
    { t: t("nomina.colComprobante"), x: M + 232 },
    { t: t("nomina.colEstado"), x: W - M - 2, der: true },
  ];
  const cabecera = () => {
    doc.setFillColor(...FONDO);
    doc.rect(M, y, W - M * 2, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...NAVY);
    for (const c of cols) doc.text(c.t, c.x, y + 5.3, c.der ? { align: "right" } : undefined);
    doc.setFont("helvetica", "normal");
    y += 8;
  };
  cabecera();
  for (const e of lista) {
    if (y > H - 16) { doc.addPage(); y = 16; cabecera(); }
    const p = e.pago;
    const fila = [
      e.nombre.slice(0, 32), (e.departamento || "—").slice(0, 22), (e.cargo || "—").slice(0, 34),
      p ? fmt(p.devengado, e) : "—", p ? fmt(p.deducciones, e) : "—", p ? fmt(p.neto, e) : "—",
      p?.comprobante ?? "—",
      p ? `${t(`nomina.est${p.estado}`)}${p.fechaPago ? ` · ${fechaCorta(p.fechaPago)}` : ""}` : t("nomina.estSIN"),
    ];
    doc.setFontSize(8.5);
    doc.setTextColor(...NAVY);
    cols.forEach((c, i) => doc.text(fila[i], c.x, y + 5.3, c.der ? { align: "right" } : undefined));
    doc.setDrawColor(...BORDE);
    doc.line(M, y + 8, W - M, y + 8);
    y += 8;
  }
  doc.save(`nomina-${(conPago[0]?.pago?.periodo) ?? "reporte"}.pdf`);
}

/** CSV con BOM y «;» — Excel lo abre con tildes y columnas bien separadas. */
export function exportarNominaExcel(lista: ApiNominaEmpleado[], t: T, periodo: string) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const num = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
  const cab = [
    t("nomina.colEmpleado"), t("nomina.sede"), t("nomina.colDepartamento"), t("nomina.colCargo"),
    t("nomina.salarioBase"), "Comisiones", "Otros devengos", t("nomina.totalDevengado"), t("nomina.totalDeducciones"),
    t("nomina.netoPagar"), "Moneda", t("nomina.colMetodo"), t("nomina.colComprobante"), t("nomina.colEstado"), t("nomina.colFecha"),
  ];
  const filas = lista.map((e) => {
    const p = e.pago;
    return [
      e.nombre, e.sedeNombre, e.departamento, e.cargo,
      num(p?.salarioBase ?? e.salarioBase), num(p?.comisiones), num(p?.otrosDevengos), num(p?.devengado), num(p?.deducciones), num(p?.neto),
      e.moneda, t(`nomina.met${p?.metodo ?? e.metodoPagoNomina}`), p?.comprobante, p ? t(`nomina.est${p.estado}`) : t("nomina.estSIN"),
      p?.fechaPago ? p.fechaPago.slice(0, 10) : "",
    ].map(esc).join(";");
  });
  const csv = "﻿" + [cab.map(esc).join(";"), ...filas].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `nomina-${periodo}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
