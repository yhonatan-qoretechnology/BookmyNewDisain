"use client";
/* ============================================================
   Facturas Electrónicas — grupos enviados a la DIAN (View)
   ------------------------------------------------------------
   Cada envío desde Facturación → Facturas crea un grupo
   (FE-AAAAMMDD-NNN) con sus facturas: GET /payments/dian/envios.
   · KPIs del rango: grupos, facturas, total y último envío, con
     la variación frente al periodo anterior de la misma duración.
   · Filtros: rango de fechas, estado y búsqueda (grupo, cliente,
     NIT). «Descargar Reporte PDF» saca los grupos marcados o, si
     no hay ninguno, todos los filtrados.
   · Tabla de grupos que se despliegan con sus facturas; cada
     factura se descarga en PDF (el mismo de Facturación).
============================================================ */
import { Fragment, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ROUTES } from "@/constants";
import type { ApiEnvioDian } from "@/api/types";
import { EmisorController, type Factura, FacturasController } from "@/controllers/FacturacionControllers";
import { useData } from "@/hooks/useData";
import { usePaginacion } from "@/hooks/usePaginacion";
import { useRegion } from "@/context/RegionContext";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Panel from "@/components/ui/Panel";
import { AnimatedNumber } from "@/components/animations";
import Icon from "@/components/ui/Icon";
import EmptyState from "@/components/ui/EmptyState";
import PlanProLock from "@/components/plan/PlanProLock";
import { descargarFacturaPdf, descargarFacturasPdf } from "@/components/facturacion/facturaPdf";
import { descargarReporteDian } from "@/components/facturacion/reporteDianPdf";
import styles from "./electronicas.module.css";

const POR_PAGINA = 10;
const pad = (n: number) => String(n).padStart(2, "0");
const isoLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fechaCorta = (iso: string) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const horaAmPm = (iso: string) => {
  const d = new Date(iso);
  const h = d.getHours();
  return `${pad(((h + 11) % 12) + 1)}:${pad(d.getMinutes())} ${h < 12 ? "AM" : "PM"}`;
};
const fechaHora = (iso: string) => `${fechaCorta(iso)} - ${horaAmPm(iso)}`;
const numFactura = (n: number | null, id: number) => (n != null ? `F-${String(n).padStart(6, "0")}` : `#${id}`);
const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Variación en % frente al periodo anterior; null si no hay con qué comparar */
function variacion(actual: number, antes: number): number | null {
  if (!antes) return null;
  return Math.round(((actual - antes) / antes) * 100);
}

export default function FacturasElectronicasPage() {
  const { t, locale } = useI18n();
  const { session } = useSession();
  const { pais, fmtMoneda, etiqueta } = useRegion();
  const { toast } = useUi();
  const reduce = useReducedMotion();

  /* Rango por defecto: el mes en curso */
  const hoy = new Date();
  const [desde, setDesde] = useState(() => isoLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 1)));
  const [hasta, setHasta] = useState(() => isoLocal(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)));
  const [estado, setEstado] = useState("");
  const [q, setQ] = useState("");
  const [abiertos, setAbiertos] = useState<Set<number> | null>(null);
  const [marcados, setMarcados] = useState<Set<number>>(new Set());
  const [facturasMarcadas, setFacturasMarcadas] = useState<Set<number>>(new Set());
  const [bajando, setBajando] = useState<number | null>(null);
  const [reporte, setReporte] = useState(false);
  const [bajandoGrupo, setBajandoGrupo] = useState<number | null>(null);

  const { data: grupos, loading, error } = useData(
    () => FacturasController.enviosDian(),
    [session?.id, session?.negocioId, session?.sedeId],
    [] as ApiEnvioDian[],
  );
  const sinAccesoPro = !!error && error.includes("Bookmy CRM Pro");

  const enRango = (iso: string, a: string, b: string) => {
    const d = isoLocal(new Date(iso));
    return (!a || d >= a) && (!b || d <= b);
  };

  /* Filtrado: rango + estado + búsqueda (grupo, cliente, NIT, negocio) */
  const filtrados = useMemo(() => {
    const term = sinTildes(q.trim());
    return grupos.filter((g) => {
      if (!enRango(g.createdAt, desde, hasta)) return false;
      if (estado && g.estado !== estado) return false;
      if (!term) return true;
      const campos = [g.codigo, g.empresaNombre ?? "", g.empresaNit ?? "", ...g.facturas.map((f) => f.cliente ?? ""), ...g.facturas.map((f) => numFactura(f.numeroFactura, f.paymentId))];
      return campos.some((c) => sinTildes(c).includes(term));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grupos, desde, hasta, estado, q]);

  /* KPIs del rango y del periodo anterior de la misma duración */
  const kpis = useMemo(() => {
    const calc = (lista: ApiEnvioDian[]) => ({
      grupos: lista.length,
      facturas: lista.reduce((s, g) => s + g.facturas.length, 0),
      total: lista.reduce((s, g) => s + g.total, 0),
    });
    const actual = calc(filtrados);
    let previo = { grupos: 0, facturas: 0, total: 0 };
    if (desde && hasta) {
      const a = new Date(`${desde}T00:00:00`);
      const b = new Date(`${hasta}T00:00:00`);
      const dias = Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
      const pa = new Date(a); pa.setDate(pa.getDate() - dias);
      const pb = new Date(a); pb.setDate(pb.getDate() - 1);
      previo = calc(grupos.filter((g) => enRango(g.createdAt, isoLocal(pa), isoLocal(pb)) && (!estado || g.estado === estado)));
    }
    const ultimo = grupos[0]?.createdAt ?? null;
    return {
      ...actual,
      dGrupos: variacion(actual.grupos, previo.grupos),
      dFacturas: variacion(actual.facturas, previo.facturas),
      dTotal: variacion(actual.total, previo.total),
      ultimo,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtrados, grupos, desde, hasta, estado]);

  const haceDias = (iso: string) => {
    const dias = Math.floor((new Date(isoLocal(new Date())).getTime() - new Date(isoLocal(new Date(iso))).getTime()) / 86400000);
    return dias <= 0 ? t("dian.hoy") : dias === 1 ? t("dian.haceUnDia") : t("dian.haceDias", { n: dias });
  };
  
  /* El icono nativo del calendario se oculta (el del diseño va a la izquierda): se abre al pulsar */
  const abrirSelector = (e: React.MouseEvent<HTMLInputElement>) => {
    try { (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.(); } catch { /* sin soporte */ }
  };

  const pagina = usePaginacion(filtrados, { porPagina: POR_PAGINA, resetKey: `${desde}|${hasta}|${estado}|${q}` });

  /* El primero de la página sale desplegado, como en el diseño */
  const abiertosEf = abiertos ?? new Set(pagina.visibles[0] ? [pagina.visibles[0].id] : []);
  const alternarAbierto = (id: number) => {
    const sig = new Set(abiertosEf);
    if (sig.has(id)) sig.delete(id); else sig.add(id);
    setAbiertos(sig);
  };
  const alternar = (set: Set<number>, fijar: (s: Set<number>) => void, id: number) => {
    const sig = new Set(set);
    if (sig.has(id)) sig.delete(id); else sig.add(id);
    fijar(sig);
  };
  const todosMarcados = pagina.visibles.length > 0 && pagina.visibles.every((g) => marcados.has(g.id));
  const alternarTodos = () => {
    const sig = new Set(marcados);
    for (const g of pagina.visibles) { if (todosMarcados) sig.delete(g.id); else sig.add(g.id); }
    setMarcados(sig);
  };

  const textosFactura = () => {
    const doc = t("facturacion.docFactura");
    return {
      factura: doc, emitida: t("facturacion.emitida"), receptor: t("facturacion.receptor"),
      concepto: t("facturacion.concepto"), cantidad: t("facturacion.cantidad"), precio: t("facturacion.precio"),
      subtotal: t("facturacion.subtotal"), total: t("gastos.total"), estado: t("common.state"),
      reserva: t("facturacion.reserva"), sede: t("facturacion.sede"), nit: etiqueta("fiscal"),
      servicio: t("common.service"), fecha: t("common.date"), cliente: t("common.client"),
      metodoPago: t("common.price"), profesional: t("common.specialist"), pie: doc,
    };
  };

  /* Todo el grupo en un PDF: una factura por página */
  const descargarGrupo = async (g: ApiEnvioDian) => {
    setBajandoGrupo(g.id);
    try {
      if (!cacheFacturas.current) cacheFacturas.current = await FacturasController.list(session, {}, locale, pais.moneda);
      const lista = g.facturas
        .map((x) => cacheFacturas.current!.find((f) => f.apiId === x.paymentId))
        .filter((f): f is Factura => !!f);
      if (!lista.length) { toast(t("dian.pdfNoEncontrado"), "error"); return; }
      const emisores = new Map<string, Awaited<ReturnType<typeof EmisorController.get>>>();
      const conEmisor = [];
      for (const f of lista) {
        const clave = f.sedeId ?? "";
        if (!emisores.has(clave)) emisores.set(clave, await EmisorController.get(session, f.sedeId));
        conEmisor.push({ factura: f, emisor: emisores.get(clave)! });
      }
      await descargarFacturasPdf(conEmisor, textosFactura(), { locale: pais.locale, decimales: pais.decimalesMoneda }, `${g.codigo}.pdf`);
      toast(t("dian.grupoListo", { n: lista.length, codigo: g.codigo }), "success");
    } catch {
      toast(t("facturacion.pdfError"), "error");
    } finally {
      setBajandoGrupo(null);
    }
  };

  /* PDF de una factura: el mismo que en Facturación (se busca por id de pago) */
  const cacheFacturas = useRef<Factura[] | null>(null);
  const descargarFactura = async (paymentId: number) => {
    setBajando(paymentId);
    try {
      if (!cacheFacturas.current) cacheFacturas.current = await FacturasController.list(session, {}, locale, pais.moneda);
      const f = cacheFacturas.current.find((x) => x.apiId === paymentId);
      if (!f) { toast(t("dian.pdfNoEncontrado"), "error"); return; }
      const emisor = await EmisorController.get(session, f.sedeId);
      await descargarFacturaPdf(f, emisor, textosFactura(), { locale: pais.locale, decimales: pais.decimalesMoneda });
      toast(t("facturacion.pdfListo"), "success");
    } catch {
      toast(t("facturacion.pdfError"), "error");
    } finally {
      setBajando(null);
    }
  };
  const descargarMarcadasDe = async (g: ApiEnvioDian) => {
    for (const f of g.facturas) if (facturasMarcadas.has(f.paymentId)) await descargarFactura(f.paymentId);
  };

  const descargarReporte = async () => {
    const lista = marcados.size ? filtrados.filter((g) => marcados.has(g.id)) : filtrados;
    setReporte(true);
    try {
      await descargarReporteDian(lista, {
        titulo: t("dian.reporteTitulo"),
        periodo: t("dian.reportePeriodo", { desde: desde ? fechaCorta(`${desde}T12:00:00`) : "—", hasta: hasta ? fechaCorta(`${hasta}T12:00:00`) : "—" }),
        grupos: t("dian.statGrupos"), facturas: t("dian.colFacturas"), total: t("dian.statTotal"),
        grupo: (codigo) => t("dian.grupo", { codigo }),
        enviadoEl: (fecha) => t("dian.enviadoEl", { fecha }),
        estado: (e) => t(`dian.est${e}`),
        colFactura: t("dian.subFactura"), colCliente: t("dian.subCliente"), colNit: t("dian.subNit"),
        colFecha: t("dian.subFecha"), colValor: t("dian.subValor"), consumidorFinal: t("dian.consumidorFinal"),
        generado: fechaHora(new Date().toISOString()),
      }, { moneda: fmtMoneda, fecha: fechaCorta, fechaHora });
      toast(t("dian.reporteListo"), "success");
    } catch {
      toast(t("facturacion.pdfError"), "error");
    } finally {
      setReporte(false);
    }
  };

  if (sinAccesoPro) return <PlanProLock modulo="facturacion" />;

  return (
    <>
      {/* ── KPIs, como en el diseño: icono en círculo, valor y variación ── */}
      <div className={styles.kpis}>
        {([
          { tono: "verde", icon: "check", label: t("dian.statGrupos"), valor: <AnimatedNumber value={kpis.grupos} />, d: kpis.dGrupos },
          { tono: "lila", icon: "fileText", label: t("dian.statFacturas"), valor: <AnimatedNumber value={kpis.facturas} />, d: kpis.dFacturas },
          { tono: "verde", icon: "dollar", label: t("dian.statTotal"), valor: <AnimatedNumber value={kpis.total} format={fmtMoneda} />, d: kpis.dTotal },
          { tono: "ambar", icon: "calendar", label: t("dian.statUltimo"), valor: kpis.ultimo ? fechaCorta(kpis.ultimo) : t("dian.sinEnvios"), d: null, nota: kpis.ultimo ? haceDias(kpis.ultimo) : undefined },
        ] as { tono: string; icon: string; label: string; valor: React.ReactNode; d: number | null; nota?: string }[]).map((k, i) => (
          <motion.div
            key={k.label}
            className={styles.kpi}
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reduce ? 0 : i * 0.07, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
            whileHover={reduce ? undefined : { y: -3 }}
          >
            <span className={`${styles.kpiIcono} ${styles[k.tono]}`}><span><Icon name={k.icon} width={20} height={20} /></span></span>
            <div className={styles.kpiTexto}>
              <span className={styles.kpiLabel}>{k.label}</span>
              <span className={styles.kpiValor}>
                {k.valor}
                {k.d != null && <span className={k.d >= 0 ? styles.kpiSube : styles.kpiBaja}>{k.d >= 0 ? "↑" : "↓"} {Math.abs(k.d)}%</span>}
              </span>
            </div>
            {k.nota && <span className={styles.kpiNota}>{k.nota}</span>}
          </motion.div>
        ))}
      </div>

      {/* ── Filtros ── */}
      <Panel>
        <div className={styles.filtros}>
          <div className={styles.rango}>
            <span className={styles.rangoLabel}><Icon name="calendar" width={18} height={18} />{t("dian.rangoFechas")}</span>
            <div className={styles.fechas}>
              <label className={styles.fecha}>
                <Icon name="calendar" width={16} height={16} />
                <input type="date" onClick={abrirSelector} value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} aria-label={t("common.date")} />
              </label>
              <span className={styles.flecha} aria-hidden><Icon name="arrow-right" width={15} height={15} /></span>
              <label className={styles.fecha}>
                <Icon name="calendar" width={16} height={16} />
                <input type="date" onClick={abrirSelector} value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} aria-label={t("common.date")} />
              </label>
            </div>
          </div>
          <label className={styles.estado}>
            <span>{t("dian.estado")}</span>
            <select value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">{t("dian.todosEstados")}</option>
              <option value="ENVIADO">{t("dian.estENVIADO")}</option>
              <option value="PENDIENTE">{t("dian.estPENDIENTE")}</option>
              <option value="RECHAZADO">{t("dian.estRECHAZADO")}</option>
            </select>
            <Icon name="chevron" width={14} height={14} />
          </label>
          <label className={styles.buscar}>
            <Icon name="search" width={16} height={16} />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("dian.buscar")} />
          </label>
          <button type="button" className={styles.reporte} onClick={descargarReporte} disabled={reporte || filtrados.length === 0}>
            {reporte ? <span className={styles.spinner} /> : <Icon name="download" width={16} height={16} />}
            {t("dian.descargarReporte")}
          </button>
        </div>
      </Panel>

      {/* ── Grupos ── */}
      <Panel>
        {filtrados.length === 0 ? (
          <div className={styles.vacio}>
            <EmptyState
              icon="fileText"
              title={loading ? t("pages.facturasElectronicas.accent") : t("dian.vacioTitulo")}
              message={loading ? undefined : t("dian.vacioMsg")}
            />
            {!loading && <Link href={ROUTES.facturasDian} className={styles.irFacturas}>{t("dian.irAFacturas")}</Link>}
          </div>
        ) : (
          <>
            <div className={styles.tablaWrap}>
              <table className={styles.tabla}>
                <thead>
                  <tr>
                    <th className={styles.colCheck}>
                      <input type="checkbox" className={styles.check} checked={todosMarcados} onChange={alternarTodos} aria-label={t("dian.seleccionarTodas")} />
                    </th>
                    <th>{t("dian.colGrupo")}</th>
                    <th>{t("dian.colFechaEnvio")}</th>
                    <th>{t("dian.colCliente")}</th>
                    <th className={styles.centro}>{t("dian.colFacturas")}</th>
                    <th className={styles.centro}>{t("dian.colTotal")}</th>
                    <th className={styles.centro}>{t("dian.colEstado")}</th>
                    <th className={styles.centro}>{t("dian.colAcciones")}</th>
                  </tr>
                </thead>
                <tbody>
                  {pagina.visibles.map((g, i) => {
                    const abierto = abiertosEf.has(g.id);
                    const marcadasDe = g.facturas.filter((f) => facturasMarcadas.has(f.paymentId)).length;
                    return (
                      <Fragment key={g.id}>
                        <motion.tr
                          className={`${styles.grupo} ${abierto ? styles.grupoAbierto : ""}`}
                          initial={reduce ? false : { opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: reduce ? 0 : 0.05 + i * 0.05, duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
                        >
                          <td className={styles.colCheck}>
                            {abierto ? (
                              <button type="button" className={styles.menos} onClick={() => alternarAbierto(g.id)} aria-label={t("dian.ocultarDetalle")}>
                                <span />
                              </button>
                            ) : (
                              <input type="checkbox" className={styles.check} checked={marcados.has(g.id)}
                                onChange={() => alternar(marcados, setMarcados, g.id)} aria-label={t("dian.grupo", { codigo: g.codigo })} />
                            )}
                          </td>
                          <td>
                            <div className={styles.grupoNombre}>
                              <b>{t("dian.grupo", { codigo: g.codigo })}</b>
                              <span className={styles.pill}>{t(`dian.est${g.estado}`)}</span>
                            </div>
                            {abierto && <div className={styles.enviadoEl}>{t("dian.enviadoEl", { fecha: fechaHora(g.createdAt) })}</div>}
                          </td>
                          <td className={styles.muted}>{abierto ? "" : fechaHora(g.createdAt)}</td>
                          <td className={styles.muted}>{session?.role === "superadmin" ? g.empresaNombre ?? "" : ""}</td>
                          <td className={styles.centro}><span className={styles.cuenta}>{g.facturas.length}</span></td>
                          <td className={styles.centro}><b className={styles.total}>{fmtMoneda(g.total)}</b></td>
                          <td className={styles.centro}><span className={`${styles.estadoTxt} ${styles[`est${g.estado}`]}`}>{t(`dian.est${g.estado}`)}</span></td>
                          <td className={styles.centro}>
                            <div className={styles.acciones}>
                            <button type="button" className={styles.descargarGrupo} onClick={() => descargarGrupo(g)} disabled={bajandoGrupo === g.id}
                              title={t("dian.descargarGrupo")} aria-label={`${t("dian.descargarGrupo")} ${g.codigo}`}>
                              {bajandoGrupo === g.id ? <span className={styles.spinnerMini} /> : <Icon name="download" width={14} height={14} />}
                              <span>PDF</span>
                            </button>
                            {abierto ? (
                              <button type="button" className={styles.detalleAbierto} onClick={() => alternarAbierto(g.id)} aria-expanded>
                                <Icon name="search" width={14} height={14} />
                                {t("dian.verDetalle")}
                                <span className={styles.chevArriba}><Icon name="chevron" width={14} height={14} /></span>
                              </button>
                            ) : (
                              <div className={styles.acciones}>
                                <button type="button" className={styles.detalle} onClick={() => alternarAbierto(g.id)} aria-expanded={false}>{t("dian.verDetalle")}</button>
                                <button type="button" className={styles.chevBtn} onClick={() => alternarAbierto(g.id)} aria-label={t("dian.verDetalle")}>
                                  <Icon name="chevron" width={14} height={14} />
                                </button>
                              </div>
                            )}
                            </div>
                          </td>
                        </motion.tr>
                        <tr className={styles.detalleFila}>
                          <td colSpan={8}>
                            <AnimatePresence initial={false}>
                              {abierto && (
                                <motion.div
                                  initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                                  animate={reduce ? { opacity: 1 } : { height: "auto", opacity: 1 }}
                                  exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                                  transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
                                  style={{ overflow: "hidden" }}
                                >
                                  <div className={styles.sub}>
                                    <table className={styles.subTabla}>
                                      <thead>
                                        <tr>
                                          <th className={styles.colCheck}>
                                            <input type="checkbox" className={styles.check}
                                              checked={marcadasDe > 0 && marcadasDe === g.facturas.length}
                                              onChange={() => {
                                                const sig = new Set(facturasMarcadas);
                                                const todas = marcadasDe === g.facturas.length;
                                                for (const f of g.facturas) { if (todas) sig.delete(f.paymentId); else sig.add(f.paymentId); }
                                                setFacturasMarcadas(sig);
                                              }}
                                              aria-label={t("dian.seleccionarTodas")} />
                                          </th>
                                          <th>{t("dian.subFactura")}</th>
                                          <th>{t("dian.subCliente")}</th>
                                          <th>{t("dian.subNit")}</th>
                                          <th>{t("dian.subFecha")}</th>
                                          <th className={styles.derecha}>{t("dian.subValor")}</th>
                                          <th className={styles.centro}>{t("dian.subEstado")}</th>
                                          <th className={styles.centro}>
                                            {marcadasDe > 0 ? (
                                              <button type="button" className={styles.pdf} onClick={() => descargarMarcadasDe(g)}>
                                                <Icon name="download" width={13} height={13} /> PDF ({marcadasDe})
                                              </button>
                                            ) : t("dian.subDescargar")}
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {g.facturas.map((f, j) => (
                                          <motion.tr
                                            key={f.paymentId}
                                            initial={reduce ? false : { opacity: 0, y: 6 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: reduce ? 0 : 0.06 + j * 0.035, duration: 0.25 }}
                                          >
                                            <td className={styles.colCheck}>
                                              <input type="checkbox" className={styles.check} checked={facturasMarcadas.has(f.paymentId)}
                                                onChange={() => alternar(facturasMarcadas, setFacturasMarcadas, f.paymentId)}
                                                aria-label={numFactura(f.numeroFactura, f.paymentId)} />
                                            </td>
                                            <td>{numFactura(f.numeroFactura, f.paymentId)}</td>
                                            <td className={styles.cliente}>{f.cliente || "—"}</td>
                                            <td className={styles.muted}>{t("dian.consumidorFinal")}</td>
                                            <td>{fechaCorta(f.fecha)}</td>
                                            <td className={styles.derecha}>{fmtMoneda(f.valor)}</td>
                                            <td className={styles.centro}><span className={`${styles.estadoTxt} ${styles.estENVIADO}`}>{t("dian.estadoFactura")}</span></td>
                                            <td className={styles.centro}>
                                              <button type="button" className={styles.pdf} onClick={() => descargarFactura(f.paymentId)} disabled={bajando === f.paymentId}>
                                                {bajando === f.paymentId ? <span className={styles.spinnerMini} /> : <Icon name="download" width={13} height={13} />} PDF
                                              </button>
                                            </td>
                                          </motion.tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ── Pie: cuántos se ven y páginas ── */}
            <div className={styles.pie}>
              <span>{t("dian.mostrando", { desde: pagina.desde, hasta: pagina.hasta, total: pagina.total })}</span>
              <div className={styles.paginas}>
                <button type="button" className={styles.pag} disabled={pagina.pagina <= 1} onClick={() => pagina.irA(pagina.pagina - 1)} aria-label={t("dian.anterior")}>
                  <Icon name="chevron-left" width={15} height={15} />
                </button>
                {Array.from({ length: pagina.totalPaginas }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" className={`${styles.pag} ${n === pagina.pagina ? styles.pagActiva : ""}`}
                    onClick={() => pagina.irA(n)} aria-current={n === pagina.pagina ? "page" : undefined}>{n}</button>
                ))}
                <button type="button" className={styles.pag} disabled={pagina.pagina >= pagina.totalPaginas} onClick={() => pagina.irA(pagina.pagina + 1)} aria-label={t("dian.siguiente")}>
                  <Icon name="chevron-right" width={15} height={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
