"use client";
/* ============================================================
   Control de Nómina — Personal → Nómina (View)
   ------------------------------------------------------------
   Un mes a la vez (selector arriba). GET /nomina trae a cada
   empleado con su configuración (salario, comisión, cargo…) y, si
   el mes ya se procesó, su pago con el cálculo del país:
     · Colombia: salud y pensión 4 % + 4 %, FSP, auxilio de
       transporte y prima en junio/diciembre.
     · España: Seguridad Social del trabajador, IRPF y pagas extra.
   «Procesar Nómina» crea los pagos del mes como Pendientes;
   el negocio paga por su banco y los marca como Pagados. Bookmy
   no mueve el dinero. Cada pago tiene su recibo en PDF.
============================================================ */
import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ApiNominaEmpleado, ApiNominaHistorico } from "@/api/types";
import { fotoUrl } from "@/constants";
import { NominaController, type ConfigNomina } from "@/controllers/NominaController";
import { FiltroFacturasController } from "@/controllers/FacturacionControllers";
import { useData } from "@/hooks/useData";
import { usePaginacion } from "@/hooks/usePaginacion";
import { useRegion } from "@/context/RegionContext";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Modal, { ModalActions } from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import PlanProLock from "@/components/plan/PlanProLock";
import { AnimatedNumber } from "@/components/animations";
import { descargarReciboNomina, descargarReporteNomina, exportarNominaExcel } from "@/components/nomina/nominaArchivos";
import ConfigNominaModal from "@/components/nomina/ConfigNominaModal";
import PagarNominaModal from "@/components/nomina/PagarNominaModal";
import styles from "./nomina.module.css";

const MESES_ES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MESES_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const CORTOS_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const CORTOS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const POR_PAGINA = 8;

const pad = (n: number) => String(n).padStart(2, "0");
const periodoDe = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const fechaCorta = (iso: string) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };

type Estado = "PAGADO" | "PENDIENTE" | "FALLIDO" | "SIN" | "CONFIG";
const estadoDe = (e: ApiNominaEmpleado): Estado =>
  e.pago ? e.pago.estado : (e.salarioBase ?? 0) > 0 || e.comisionPct > 0 ? "SIN" : "CONFIG";

export default function NominaPage() {
  const { t, locale } = useI18n();
  const { session } = useSession();
  const { pais } = useRegion();
  const { toast } = useUi();
  const reduce = useReducedMotion();

  const MESES = locale === "en" ? MESES_EN : MESES_ES;
  const CORTOS = locale === "en" ? CORTOS_EN : CORTOS_ES;
  const mesLargo = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;

  const [periodo, setPeriodo] = useState(() => periodoDe(new Date()));
  const [empresaId, setEmpresaId] = useState("");
  const [q, setQ] = useState("");
  const [fEstado, setFEstado] = useState("");
  const [fDepto, setFDepto] = useState("");
  const [configEmpresa, setConfigEmpresa] = useState(false);
  const [pagando, setPagando] = useState<ApiNominaEmpleado | null>(null);
  const [marcados, setMarcados] = useState<Set<number>>(new Set());
  const [procesarOpen, setProcesarOpen] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [config, setConfig] = useState<ApiNominaEmpleado | null>(null);
  const [verId, setVerId] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);

  /* Últimos 18 meses para el selector */
  const meses = useMemo(() => {
    const hoy = new Date();
    return Array.from({ length: 18 }, (_, i) => periodoDe(new Date(hoy.getFullYear(), hoy.getMonth() - i, 1)));
  }, []);

  const esSuper = session?.role === "superadmin";
  const { data: empresasOpt } = useData(() => (esSuper ? FiltroFacturasController.empresas(session) : Promise.resolve([])), [session?.id, esSuper], []);
  const filtros = { empresaId: empresaId || undefined };

  const { data: mes, loading, error, reload } = useData(
    () => NominaController.mes(periodo, filtros),
    [periodo, empresaId, session?.id],
    null,
  );
  const { data: historico, reload: reloadHist } = useData(
    () => NominaController.historico(periodo, 6, filtros),
    [periodo, empresaId, session?.id],
    [] as ApiNominaHistorico[],
  );
  const sinAccesoPro = !!error && error.includes("Bookmy CRM Pro");
  const empleados = useMemo(() => mes?.empleados ?? [], [mes]);
  const recargar = () => { void reload(); void reloadHist(); };

  /* Moneda de cada fila (la de su negocio) */
  const fmt = (n: number, e?: Pick<ApiNominaEmpleado, "moneda" | "decimales">) => {
    const moneda = e?.moneda ?? pais.moneda;
    const dec = e?.decimales ?? pais.decimalesMoneda;
    try {
      return new Intl.NumberFormat(pais.locale, { style: "currency", currency: moneda, minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
    } catch {
      return `${n.toFixed(dec)} ${moneda}`;
    }
  };
  const ref = empleados.find((e) => e.pago) ?? empleados[0];
  const fmtRef = (n: number) => fmt(n, ref);

  /* ── KPIs ── */
  const kpis = useMemo(() => {
    const conPago = empleados.filter((e) => e.pago);
    const pagados = conPago.filter((e) => e.pago?.estado === "PAGADO");
    const pendientes = conPago.filter((e) => e.pago?.estado === "PENDIENTE").length;
    const fallidos = conPago.filter((e) => e.pago?.estado === "FALLIDO").length;
    const total = conPago.reduce((s, e) => s + (e.pago?.neto ?? 0), 0);
    const fechas = pagados.map((e) => e.pago?.fechaPago).filter((f): f is string => !!f).sort();
    const prev = historico.length >= 2 ? historico[historico.length - 2] : null;
    const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : null);
    return {
      empleados: empleados.length,
      total,
      conPago: conPago.length,
      pagados: pagados.length,
      pendientes,
      fallidos,
      fechaPago: fechas[fechas.length - 1] ?? null,
      dEmpleados: prev ? pct(conPago.length || empleados.length, prev.empleados) : null,
      dTotal: prev ? pct(total, prev.total) : null,
      pctPagados: conPago.length ? Math.round((pagados.length / conPago.length) * 100) : 0,
    };
  }, [empleados, historico]);

  const porProcesar = empleados.filter((e) => estadoDe(e) === "SIN");

  /* ── Filtro de la tabla ── */
  const filtrados = useMemo(() => {
    const term = q.trim().toLowerCase();
    return empleados.filter((e) => {
      if (fEstado && estadoDe(e) !== fEstado) return false;
      if (fDepto && (e.departamento || "") !== fDepto) return false;
      if (!term) return true;
      return [e.nombre, e.email ?? "", e.departamento ?? "", e.cargo ?? "", e.pago?.comprobante ?? ""].some((c) => c.toLowerCase().includes(term));
    });
  }, [empleados, q, fEstado, fDepto]);
  const departamentos = useMemo(() => [...new Set(empleados.map((e) => e.departamento).filter((d): d is string => !!d))].sort(), [empleados]);
  const pagina = usePaginacion(filtrados, { porPagina: POR_PAGINA, resetKey: `${periodo}|${q}|${fEstado}|${fDepto}|${empresaId}` });

  const pagablesVisibles = pagina.visibles.filter((e) => e.pago && e.pago.estado !== "PAGADO");
  const todosMarcados = pagablesVisibles.length > 0 && pagablesVisibles.every((e) => marcados.has(e.pago!.id));
  const alternar = (id: number) => setMarcados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const alternarTodos = () => setMarcados((s) => {
    const n = new Set(s);
    for (const e of pagablesVisibles) { if (todosMarcados) n.delete(e.pago!.id); else n.add(e.pago!.id); }
    return n;
  });

  const error$ = (e: unknown) => toast(e instanceof Error && e.message ? e.message : t("recuperar.errGenerico"), "error");

  const procesar = async () => {
    setProcesando(true);
    try {
      await NominaController.procesar(periodo, filtros);
      toast(t("nomina.procesarOk", { mes: mesLargo(periodo) }), "success");
      setProcesarOpen(false);
      recargar();
    } catch (e) { error$(e); } finally { setProcesando(false); }
  };
  const pagar = async (ids: number[]) => {
    setOcupado(true);
    try {
      const r = await NominaController.pagar(ids);
      toast(t("nomina.pagadosOk", { n: r.actualizados }), "success");
      setMarcados(new Set());
      recargar();
    } catch (e) { error$(e); } finally { setOcupado(false); }
  };
  const cambiarEstado = async (id: number, estado: "PENDIENTE" | "PAGADO" | "FALLIDO") => {
    setOcupado(true);
    try { await NominaController.estado(id, estado); toast(t("nomina.estadoOk"), "success"); recargar(); }
    catch (e) { error$(e); } finally { setOcupado(false); }
  };
  const recalcular = async (e: ApiNominaEmpleado) => {
    if (!e.pago) return;
    setOcupado(true);
    try {
      await NominaController.borrar(e.pago.id);
      await NominaController.procesar(periodo, filtros, [e.profesionalId]);
      toast(t("nomina.recalculadoOk"), "success");
      recargar();
    } catch (err) { error$(err); recargar(); } finally { setOcupado(false); }
  };

  const ver = empleados.find((e) => e.profesionalId === verId) ?? null;
  const paisNombre = (p: string) => (p === "CO" ? "Colombia" : p === "ES" ? (locale === "en" ? "Spain" : "España") : p);

  if (sinAccesoPro) return <PlanProLock modulo="nomina" />;

  const entrar = (i: number) => (reduce ? {} : {
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: i * 0.06, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] as const },
  });

  return (
    <div className={styles.pagina}>
      {/* ── Resumen + mes ── */}
      <motion.section className={styles.cabecera} {...entrar(0)}>
        <span className={styles.cabIcono}><Icon name="calendar" width={22} height={22} /></span>
        <div className={styles.cabTexto}>
          <h2>{t("nomina.resumen")}</h2>
          <p>{t("nomina.resumenSub")}</p>
        </div>
        <div className={styles.cabFiltros}>
          <button type="button" className={styles.btnConfig} onClick={() => setConfigEmpresa(true)}
            disabled={esSuper && !empresaId} title={esSuper && !empresaId ? t("nomina.eligeEmpresaConfig") : t("nomina.configEmpresa")}>
            <Icon name="settings" width={16} height={16} /> {t("nomina.configEmpresa")}
          </button>
          {esSuper && empresasOpt.length > 0 && (
            <label className={styles.selectCaja}>
              <Icon name="building" width={16} height={16} />
              <select value={empresaId} onChange={(e) => setEmpresaId(e.target.value)} aria-label={t("facturacion.filterEmpresa")}>
                <option value="">{t("facturacion.filterEmpresa")}</option>
                {empresasOpt.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
              <Icon name="chevron" width={14} height={14} />
            </label>
          )}
          <span className={styles.mesLabel}>{t("nomina.seleccionarMes")}</span>
          <label className={styles.selectCaja}>
            <Icon name="calendar" width={16} height={16} />
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value); setMarcados(new Set()); }} aria-label={t("nomina.seleccionarMes")}>
              {meses.map((m) => <option key={m} value={m}>{mesLargo(m)}</option>)}
            </select>
            <Icon name="chevron" width={14} height={14} />
          </label>
        </div>
      </motion.section>

      {/* ── KPIs ── */}
      <div className={styles.kpis}>
        <motion.div className={styles.kpi} {...entrar(1)} whileHover={reduce ? undefined : { y: -3 }}>
          <span className={styles.kpiIcono}><Icon name="users" width={22} height={22} /></span>
          <div className={styles.kpiTexto}><b><AnimatedNumber value={kpis.empleados} /></b><span>{t("nomina.empleados")}</span></div>
          {kpis.dEmpleados != null && <span className={`${styles.kpiDelta} ${kpis.dEmpleados < 0 ? styles.kpiBaja : ""}`}><i>{kpis.dEmpleados >= 0 ? "↑" : "↓"} {Math.abs(kpis.dEmpleados)}%</i><small>{t("nomina.vsMesAnterior")}</small></span>}
        </motion.div>
        <motion.div className={styles.kpi} {...entrar(2)} whileHover={reduce ? undefined : { y: -3 }}>
          <span className={styles.kpiIcono}><Icon name="dollar" width={22} height={22} /></span>
          <div className={styles.kpiTexto}><b><AnimatedNumber value={kpis.total} format={fmtRef} /></b><span>{t("nomina.totalNomina")}</span></div>
          {kpis.dTotal != null && <span className={`${styles.kpiDelta} ${kpis.dTotal < 0 ? styles.kpiBaja : ""}`}><i>{kpis.dTotal >= 0 ? "↑" : "↓"} {Math.abs(kpis.dTotal)}%</i><small>{t("nomina.vsMesAnterior")}</small></span>}
        </motion.div>
        <motion.div className={styles.kpi} {...entrar(3)} whileHover={reduce ? undefined : { y: -3 }}>
          <span className={styles.kpiIcono}><Icon name="check" width={22} height={22} /></span>
          <div className={styles.kpiTexto}><b>{kpis.pagados} / {kpis.conPago}</b><span>{t("nomina.pagosRealizados")}</span></div>
          {kpis.conPago > 0 && <span className={styles.pill}>{kpis.pctPagados}%</span>}
        </motion.div>
        <motion.div className={styles.kpi} {...entrar(4)} whileHover={reduce ? undefined : { y: -3 }}>
          <span className={styles.kpiIcono}><Icon name="calendar" width={22} height={22} /></span>
          <div className={styles.kpiTexto}><b>{kpis.fechaPago ? fechaCorta(kpis.fechaPago) : "—"}</b><span>{t("nomina.fechaPago")}</span></div>
          <span className={`${styles.pill} ${kpis.conPago === 0 ? styles.pillGris : kpis.pagados < kpis.conPago ? styles.pillAmbar : ""}`}>
            {kpis.conPago === 0 ? t("nomina.sinProcesar") : kpis.pagados === kpis.conPago ? t("nomina.completado") : t("nomina.enCurso")}
          </span>
        </motion.div>
      </div>

      {/* ── Histórico · Estado · Acciones ── */}
      <div className={styles.medio}>
        <motion.section className={`${styles.card} ${styles.cardHist}`} {...entrar(5)}>
          <h3><Icon name="barChart" width={16} height={16} /> {t("nomina.historico")}</h3>
          <Historico datos={historico} etiqueta={(p) => `${CORTOS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`} fmt={fmtRef} reduce={!!reduce} />
        </motion.section>

        <motion.section className={styles.card} {...entrar(6)}>
          <h3>{t("nomina.estadoPagos")}</h3>
          <div className={styles.estadoCaja}>
            <Dona pct={kpis.pctPagados} reduce={!!reduce} etiqueta={t("nomina.pagadosPct")} />
            <ul className={styles.leyenda}>
              <li><i className={styles.puntoVerde} />{t("nomina.pagados")}<b>{kpis.pagados}</b></li>
              <li><i className={styles.puntoAmbar} />{t("nomina.pendientes")}<b>{kpis.pendientes}</b></li>
              <li><i className={styles.puntoRojo} />{t("nomina.fallidos")}<b>{kpis.fallidos}</b></li>
            </ul>
          </div>
        </motion.section>

        <motion.section className={styles.card} {...entrar(7)}>
          <h3>{t("nomina.acciones")}</h3>
          <div className={styles.accionesRapidas}>
            <button type="button" className={styles.btnPrincipal} onClick={() => setProcesarOpen(true)}>
              <Icon name="play" width={16} height={16} /> {t("nomina.procesar")}
              {porProcesar.length > 0 && <span className={styles.contador}>{porProcesar.length}</span>}
            </button>
            <button type="button" className={styles.btnSecundario} disabled={!empleados.length}
              onClick={async () => { await descargarReporteNomina(filtrados, t, fmt, mesLargo(periodo), fechaCorta); toast(t("nomina.reporteListo"), "success"); }}>
              <Icon name="download" width={16} height={16} /> {t("nomina.descargarPdf")}
            </button>
            <button type="button" className={styles.btnSecundario} disabled={!empleados.length}
              onClick={() => { exportarNominaExcel(filtrados, t, periodo); toast(t("nomina.excelListo"), "success"); }}>
              <Icon name="fileText" width={16} height={16} /> {t("nomina.exportarExcel")}
            </button>
          </div>
          <p className={styles.aviso}>{t("nomina.aviso")}</p>
        </motion.section>
      </div>

      {/* ── Detalle de pagos ── */}
      <motion.section className={styles.card} {...entrar(8)}>
        <div className={styles.tablaCab}>
          <h3><Icon name="list" width={16} height={16} /> {t("nomina.detalle")}</h3>
          <div className={styles.tablaFiltros}>
            <AnimatePresence>
              {marcados.size > 0 && (
                <motion.button type="button" className={styles.btnPagar} disabled={ocupado}
                  initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                  onClick={() => pagar([...marcados])}>
                  <Icon name="check" width={14} height={14} /> {t("nomina.marcarPagados", { n: marcados.size })}
                </motion.button>
              )}
            </AnimatePresence>
            <label className={styles.buscar}>
              <Icon name="search" width={15} height={15} />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("nomina.buscar")} />
            </label>
            {departamentos.length > 0 && (
              <label className={styles.selectCaja}>
                <select value={fDepto} onChange={(e) => setFDepto(e.target.value)} aria-label={t("nomina.colDepartamento")}>
                  <option value="">{t("nomina.todosDeptos")}</option>
                  {departamentos.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <Icon name="chevron" width={14} height={14} />
              </label>
            )}
            <label className={styles.selectCaja}>
              <select value={fEstado} onChange={(e) => setFEstado(e.target.value)} aria-label={t("nomina.colEstado")}>
                <option value="">{t("nomina.todosEstados")}</option>
                {(["PAGADO", "PENDIENTE", "FALLIDO", "SIN", "CONFIG"] as Estado[]).map((s) => <option key={s} value={s}>{t(`nomina.est${s}`)}</option>)}
              </select>
              <Icon name="chevron" width={14} height={14} />
            </label>
          </div>
        </div>

        {empleados.length === 0 ? (
          <div className={styles.vacio}>
            <span><Icon name="users" width={26} height={26} /></span>
            <b>{loading ? t("nomina.detalle") : t("nomina.vacioTitulo")}</b>
            {!loading && <p>{t("nomina.vacioMsg")}</p>}
          </div>
        ) : (
          <>
            <div className={styles.tablaWrap}>
              <table className={styles.tabla}>
                <thead>
                  <tr>
                    <th className={styles.colCheck}>
                      <input type="checkbox" className={styles.check} checked={todosMarcados} disabled={!pagablesVisibles.length} onChange={alternarTodos} aria-label={t("nomina.seleccionarTodos")} />
                    </th>
                    <th>{t("nomina.colEmpleado")}</th>
                    <th>{t("nomina.colDepartamento")}</th>
                    <th>{t("nomina.colCargo")}</th>
                    <th>{t("nomina.colContrato")}</th>
                    <th>{t("nomina.colSalario")}</th>
                    <th>{t("nomina.colFecha")}</th>
                    <th>{t("nomina.colMetodo")}</th>
                    <th>{t("nomina.colComprobante")}</th>
                    <th>{t("nomina.colEstado")}</th>
                    <th className={styles.centro}>{t("nomina.colAcciones")}</th>
                  </tr>
                </thead>
                <tbody>
                  {pagina.visibles.map((e, i) => {
                    const est = estadoDe(e);
                    const foto = fotoUrl(e.imagen);
                    const pagable = !!e.pago && e.pago.estado !== "PAGADO";
                    return (
                      <motion.tr key={e.profesionalId}
                        initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: reduce ? 0 : 0.04 + i * 0.035, duration: 0.3 }}>
                        <td className={styles.colCheck}>
                          <input type="checkbox" className={styles.check} disabled={!pagable}
                            checked={!!e.pago && marcados.has(e.pago.id)} onChange={() => e.pago && alternar(e.pago.id)} aria-label={e.nombre} />
                        </td>
                        <td>
                          <div className={styles.persona}>
                            {foto ? <img src={foto} alt="" /> : <span className={styles.iniciales}>{e.nombre.split(" ").map((p) => p[0]).slice(0, 2).join("")}</span>}
                            <div><b>{e.nombre}</b>{(e.email || (esSuper && e.empresaNombre)) && <small>{e.email || e.empresaNombre}</small>}</div>
                          </div>
                        </td>
                        <td>{e.departamento || <span className={styles.muted}>—</span>}</td>
                        <td>{e.cargo || <span className={styles.muted}>—</span>}</td>
                        <td>{e.tipoContrato || <span className={styles.muted}>—</span>}</td>
                        <td className={styles.num}>{e.pago ? fmt(e.pago.neto, e) : e.salarioBase ? <span className={styles.muted}>{fmt(e.salarioBase, e)}</span> : <span className={styles.muted}>—</span>}</td>
                        <td>{e.pago?.fechaPago ? fechaCorta(e.pago.fechaPago) : <span className={styles.muted}>—</span>}</td>
                        <td><span className={styles.metodo}><Icon name={(e.pago?.metodo ?? e.metodoPagoNomina) === "EFECTIVO" ? "wallet" : "building"} width={14} height={14} />{t(`nomina.met${e.pago?.metodo ?? e.metodoPagoNomina}`)}</span></td>
                        <td>
                          {e.pago ? (
                            <span className={styles.comprobanteCelda}>
                              <button type="button" className={styles.comprobante} onClick={() => descargarReciboNomina(e, t, fmt, mesLargo(periodo))}>
                                <Icon name="download" width={13} height={13} />#{e.pago.comprobante}
                              </button>
                              {e.pago.comprobanteUrl && (
                                <a className={styles.soporte} href={fotoUrl(e.pago.comprobanteUrl) ?? "#"} target="_blank" rel="noopener noreferrer" title={t("nomina.verSoporte")} aria-label={t("nomina.verSoporte")}>
                                  <Icon name="paperclip" width={13} height={13} />
                                </a>
                              )}
                            </span>
                          ) : <span className={styles.muted}>—</span>}
                        </td>
                        <td><span className={`${styles.estado} ${styles[`e${est}`]}`}>{est === "PAGADO" && <Icon name="check" width={11} height={11} />}{t(`nomina.est${est}`)}</span></td>
                        <td className={styles.centro}>
                          <div className={styles.accionesFila}>
                            {e.pago && e.pago.estado !== "PAGADO" && (
                              <button type="button" className={styles.btnPagarFila} onClick={() => setPagando(e)}>
                                <Icon name="wallet" width={13} height={13} />{t("nomina.pagarNomina")}
                              </button>
                            )}
                            {e.pago ? (
                              <button type="button" className={styles.btnVer} onClick={() => setVerId(e.profesionalId)}><Icon name="search" width={13} height={13} />{t("nomina.ver")}</button>
                            ) : (
                              <button type="button" className={styles.btnVer} onClick={() => setConfig(e)}><Icon name="settings" width={13} height={13} />{t("nomina.configurar")}</button>
                            )}
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className={styles.pie}>
              <span>{t("nomina.mostrando", { desde: pagina.desde, hasta: pagina.hasta, total: pagina.total })}</span>
              <div className={styles.paginas}>
                <button type="button" className={styles.pag} disabled={pagina.pagina <= 1} onClick={() => pagina.irA(pagina.pagina - 1)} aria-label={t("nomina.anterior")}><Icon name="chevron-left" width={15} height={15} /></button>
                {Array.from({ length: pagina.totalPaginas }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" className={`${styles.pag} ${n === pagina.pagina ? styles.pagActiva : ""}`} onClick={() => pagina.irA(n)} aria-current={n === pagina.pagina ? "page" : undefined}>{n}</button>
                ))}
                <button type="button" className={styles.pag} disabled={pagina.pagina >= pagina.totalPaginas} onClick={() => pagina.irA(pagina.pagina + 1)} aria-label={t("nomina.siguiente")}><Icon name="chevron-right" width={15} height={15} /></button>
              </div>
            </div>
          </>
        )}
      </motion.section>

      {/* ── Procesar ── */}
      <Modal open={procesarOpen} onClose={() => !procesando && setProcesarOpen(false)} maxWidth={460}>
        <div className={styles.modal}>
          <span className={styles.modalIcono}><Icon name="play" width={22} height={22} /></span>
          <h3>{t("nomina.procesarTitulo", { mes: mesLargo(periodo) })}</h3>
          {porProcesar.length ? (
            <>
              <p>{t("nomina.procesarTexto", { n: porProcesar.length, pais: [...new Set(porProcesar.map((e) => paisNombre(e.pais)))].join(", ") })}</p>
              <ul className={styles.procLista}>
                {porProcesar.slice(0, 6).map((e) => <li key={e.profesionalId}><span>{e.nombre}</span><b>{fmt(e.salarioBase ?? 0, e)}{e.comisionPct ? ` + ${e.comisionPct}%` : ""}</b></li>)}
                {porProcesar.length > 6 && <li className={styles.muted}>+{porProcesar.length - 6}</li>}
              </ul>
            </>
          ) : <p>{t("nomina.procesarSinEmpleados")}</p>}
          <ModalActions>
            <Button variant="ghost" onClick={() => setProcesarOpen(false)} disabled={procesando}>{t("nomina.cancelar")}</Button>
            <Button onClick={procesar} disabled={procesando || !porProcesar.length}>{procesando ? t("nomina.procesando") : t("nomina.confirmar")}</Button>
          </ModalActions>
        </div>
      </Modal>

      {/* ── Ver pago ── */}
      <Modal open={!!ver?.pago} onClose={() => setVerId(null)} maxWidth={520}>
        {ver?.pago && (
          <div className={styles.modal}>
            <div className={styles.verCab}>
              <div><h3>{ver.nombre}</h3><p>{[ver.cargo, ver.departamento].filter(Boolean).join(" · ") || mesLargo(periodo)}</p></div>
              <span className={`${styles.estado} ${styles[`e${ver.pago.estado}`]}`}>{t(`nomina.est${ver.pago.estado}`)}</span>
            </div>
            <p className={styles.muted}>#{ver.pago.comprobante} · {mesLargo(periodo)}{ver.pago.fechaPago ? ` · ${fechaCorta(ver.pago.fechaPago)}` : ""}</p>
            {(["DEVENGO", "DEDUCCION"] as const).map((tipo) => {
              const lineas = ver.pago!.detalle.filter((l) => l.tipo === tipo);
              if (!lineas.length) return null;
              return (
                <div key={tipo} className={styles.bloque}>
                  <h4>{tipo === "DEVENGO" ? t("nomina.devengos") : t("nomina.deducciones")}</h4>
                  {lineas.map((l, k) => (
                    <div key={k} className={styles.linea}>
                      <span>{l.concepto}{l.base != null && l.pct != null && <small>{l.pct}% × {fmt(l.base, ver)}</small>}</span>
                      <b className={tipo === "DEDUCCION" ? styles.rojo : ""}>{tipo === "DEDUCCION" ? "− " : ""}{fmt(l.valor, ver)}</b>
                    </div>
                  ))}
                </div>
              );
            })}
            <div className={styles.neto}><span>{t("nomina.netoPagar")}</span><b>{fmt(ver.pago.neto, ver)}</b></div>
            <div className={styles.verAcciones}>
              <button type="button" className={styles.btnSecundario} onClick={() => descargarReciboNomina(ver, t, fmt, mesLargo(periodo))}><Icon name="download" width={15} height={15} />{t("nomina.descargarRecibo")}</button>
              {ver.pago.comprobanteUrl ? (
                <a className={styles.btnSecundario} href={fotoUrl(ver.pago.comprobanteUrl) ?? "#"} target="_blank" rel="noopener noreferrer"><Icon name="paperclip" width={15} height={15} />{t("nomina.verSoporte")}</a>
              ) : null}
              <button type="button" className={styles.btnSecundario} onClick={() => { setVerId(null); setPagando(ver); }}>
                <Icon name="image" width={15} height={15} />{ver.pago.comprobanteUrl ? t("nomina.cambiarSoporte") : t("nomina.subirSoporte")}
              </button>
              {ver.pago.estado !== "PAGADO" && <button type="button" className={styles.btnSecundario} disabled={ocupado} onClick={() => recalcular(ver)}><Icon name="loader" width={15} height={15} />{t("nomina.recalcular")}</button>}
              <button type="button" className={styles.btnSecundario} onClick={() => { setVerId(null); setConfig(ver); }}><Icon name="settings" width={15} height={15} />{t("nomina.configurar")}</button>
            </div>
            <ModalActions>
              {ver.pago.estado === "PENDIENTE" && <Button variant="dangerGhost" disabled={ocupado} onClick={() => cambiarEstado(ver.pago!.id, "FALLIDO")}>{t("nomina.marcarFallido")}</Button>}
              {ver.pago.estado !== "PENDIENTE" && <Button variant="ghost" disabled={ocupado} onClick={() => cambiarEstado(ver.pago!.id, "PENDIENTE")}>{t("nomina.marcarPendiente")}</Button>}
              {ver.pago.estado !== "PAGADO" && <Button disabled={ocupado} onClick={() => { setVerId(null); setPagando(ver); }}>{t("nomina.pagarNomina")}</Button>}
            </ModalActions>
          </div>
        )}
      </Modal>

      {/* ── Porcentajes y conceptos de la empresa ── */}
      <ConfigNominaModal abierto={configEmpresa} empresaId={empresaId || undefined} onClose={() => setConfigEmpresa(false)} onGuardado={() => { setConfigEmpresa(false); toast(t("nomina.configEmpresaOk"), "success"); }} />

      {/* ── Pagar con comprobante ── */}
      <PagarNominaModal empleado={pagando} fmt={fmt} mes={mesLargo(periodo)} onClose={() => setPagando(null)} onPagado={() => { setPagando(null); recargar(); }} />

      {/* ── Configurar empleado ── */}
      <ConfigModal empleado={config} onClose={() => setConfig(null)} onGuardado={() => { setConfig(null); recargar(); }} />
    </div>
  );
}

/* ── Gráfica de área: total de nómina de los últimos meses ── */
function Historico({ datos, etiqueta, fmt, reduce }: { datos: ApiNominaHistorico[]; etiqueta: (p: string) => string; fmt: (n: number) => string; reduce: boolean }) {
  const W = 640, H = 210, PL = 54, PR = 26, PT = 30, PB = 30;
  const max = Math.max(1, ...datos.map((d) => d.total));
  const escala = (() => { const p = 10 ** Math.floor(Math.log10(max)); const pasos = [1, 2, 2.5, 5, 10]; const s = pasos.find((x) => x * p * 3 >= max) ?? 10; return s * p; })();
  const tope = escala * 3;
  const x = (i: number) => PL + (datos.length <= 1 ? 0 : (i * (W - PL - PR)) / (datos.length - 1));
  const y = (v: number) => PT + (H - PT - PB) * (1 - v / tope);
  const linea = datos.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.total)}`).join(" ");
  const area = datos.length ? `${linea} L${x(datos.length - 1)},${H - PB} L${x(0)},${H - PB} Z` : "";
  const ult = datos[datos.length - 1];
  const corto = (n: number) => fmt(n).replace(/[.,]00(?=\D*$)/, "");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.grafica} role="img" aria-label="histórico">
      <defs>
        <linearGradient id="nomArea" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity=".28" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3].map((k) => (
        <g key={k}>
          <line x1={PL} x2={W - PR} y1={y(escala * k)} y2={y(escala * k)} className={styles.gRejilla} />
          <text x={PL - 10} y={y(escala * k) + 4} textAnchor="end" className={styles.gEje}>{corto(escala * k)}</text>
        </g>
      ))}
      {area && <motion.path d={area} fill="url(#nomArea)" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }} />}
      {linea && <motion.path d={linea} className={styles.gLinea} initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }} />}
      {datos.map((d, i) => (
        <g key={d.periodo}>
          <motion.circle cx={x(i)} cy={y(d.total)} r={i === datos.length - 1 ? 6 : 4.5}
            className={i === datos.length - 1 ? styles.gPuntoUlt : styles.gPunto}
            initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.25 + i * 0.12 }} />
          <text x={x(i)} y={H - 8} textAnchor="middle" className={i === datos.length - 1 ? styles.gEjeFuerte : styles.gEje}>{etiqueta(d.periodo)}</text>
        </g>
      ))}
      {ult && ult.total > 0 && (
        <g transform={`translate(${Math.min(x(datos.length - 1), W - 70)}, ${y(ult.total) - 30})`}>
          <rect x={-62} y={-14} width={124} height={24} rx={7} className={styles.gTip} />
          <text x={0} y={2} textAnchor="middle" className={styles.gTipTxt}>{corto(ult.total)}</text>
        </g>
      )}
    </svg>
  );
}

/* ── Dona del % pagado ── */
function Dona({ pct, reduce, etiqueta }: { pct: number; reduce: boolean; etiqueta: string }) {
  const R = 54, C = 2 * Math.PI * R;
  return (
    <div className={styles.dona}>
      <svg viewBox="0 0 140 140">
        <circle cx="70" cy="70" r={R} className={styles.donaFondo} />
        <motion.circle cx="70" cy="70" r={R} className={styles.donaArco} strokeDasharray={C}
          initial={reduce ? false : { strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - pct / 100) }}
          transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1], delay: 0.3 }} transform="rotate(-90 70 70)" />
      </svg>
      <div className={styles.donaTexto}><b><AnimatedNumber value={pct} />%</b><span>{etiqueta}</span></div>
    </div>
  );
}

/* ── Modal de configuración de nómina de un empleado ── */
function ConfigModal({ empleado, onClose, onGuardado }: { empleado: ApiNominaEmpleado | null; onClose: () => void; onGuardado: () => void }) {
  const { t } = useI18n();
  const { toast } = useUi();
  const [form, setForm] = useState<ConfigNomina>({});
  const [guardando, setGuardando] = useState(false);
  const [deId, setDeId] = useState<number | null>(null);
  if (empleado && deId !== empleado.profesionalId) {
    setDeId(empleado.profesionalId);
    setForm({
      salarioBase: empleado.salarioBase, comisionPct: empleado.comisionPct, departamento: empleado.departamento,
      cargo: empleado.cargo, metodoPagoNomina: empleado.metodoPagoNomina, pagasAnuales: empleado.pagasAnuales, retencionIrpf: empleado.retencionIrpf, tipoContrato: empleado.tipoContrato ?? null,
    });
  }
  if (!empleado && deId !== null) setDeId(null);
  const set = <K extends keyof ConfigNomina>(k: K, v: ConfigNomina[K]) => setForm((f) => ({ ...f, [k]: v }));
  const num = (v: string) => (v === "" ? null : Number(v));

  const guardar = async () => {
    if (!empleado) return;
    setGuardando(true);
    try {
      await NominaController.configurar(empleado.profesionalId, {
        ...form,
        salarioBase: form.salarioBase == null ? null : Number(form.salarioBase),
        comisionPct: Number(form.comisionPct ?? 0),
        retencionIrpf: Number(form.retencionIrpf ?? 0),
      });
      toast(t("nomina.configOk"), "success");
      onGuardado();
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : t("recuperar.errGenerico"), "error");
    } finally { setGuardando(false); }
  };

  return (
    <Modal open={!!empleado} onClose={() => !guardando && onClose()} maxWidth={680}>
      {empleado && (
        <div className={styles.modal}>
          <h3>{t("nomina.configTitulo", { nombre: empleado.nombre })}</h3>
          <p className={styles.regla}>{empleado.pais === "CO" ? t("nomina.reglaCO") : empleado.pais === "ES" ? t("nomina.reglaES") : t("nomina.reglaOtro")}</p>
          <div className={styles.formGrid}>
            <label className={styles.campo}><span>{t("nomina.salarioBase")} ({empleado.moneda})</span>
              <input type="number" min={0} step="any" value={form.salarioBase ?? ""} onChange={(e) => set("salarioBase", num(e.target.value))} /></label>
            <label className={styles.campo}><span>{t("nomina.comision")}</span>
              <input type="number" min={0} max={100} step="0.5" value={form.comisionPct ?? 0} onChange={(e) => set("comisionPct", Number(e.target.value))} />
              <small>{t("nomina.comisionHint")}</small></label>
            <label className={styles.campo}><span>{t("nomina.departamento")}</span>
              <input value={form.departamento ?? ""} maxLength={60} onChange={(e) => set("departamento", e.target.value)} /></label>
            <label className={styles.campo}><span>{t("nomina.cargo")}</span>
              <input value={form.cargo ?? ""} maxLength={80} onChange={(e) => set("cargo", e.target.value)} /></label>
            <label className={styles.campo}><span>{t("nomina.tipoContrato")}</span>
              <select value={form.tipoContrato ?? ""} onChange={(e) => set("tipoContrato", e.target.value || null)}>
                <option value="">—</option>
                {["Indefinido", "Fijo", "Obra o labor", "Prestación de servicios", "Prácticas"].map((c) => <option key={c} value={c}>{t(`nomina.contrato_${c.replace(/\s|ó|á/g, "")}`)}</option>)}
              </select></label>
            <label className={styles.campo}><span>{t("nomina.metodo")}</span>
              <select value={form.metodoPagoNomina ?? "TRANSFERENCIA"} onChange={(e) => set("metodoPagoNomina", e.target.value as "TRANSFERENCIA" | "EFECTIVO")}>
                <option value="TRANSFERENCIA">{t("nomina.metTRANSFERENCIA")}</option>
                <option value="EFECTIVO">{t("nomina.metEFECTIVO")}</option>
              </select></label>
            {empleado.pais === "ES" && (
              <>
                <label className={styles.campo}><span>{t("nomina.pagas")}</span>
                  <select value={form.pagasAnuales ?? 14} onChange={(e) => set("pagasAnuales", Number(e.target.value))}>
                    <option value={14}>{t("nomina.pagas14")}</option>
                    <option value={12}>{t("nomina.pagas12")}</option>
                  </select></label>
                <label className={styles.campo}><span>{t("nomina.irpf")}</span>
                  <input type="number" min={0} max={60} step="0.01" value={form.retencionIrpf ?? 0} onChange={(e) => set("retencionIrpf", Number(e.target.value))} />
                  <small>{t("nomina.irpfHint")}</small></label>
              </>
            )}
          </div>
          <ModalActions>
            <Button variant="ghost" onClick={onClose} disabled={guardando}>{t("nomina.cancelar")}</Button>
            <Button onClick={guardar} disabled={guardando}>{t("nomina.guardar")}</Button>
          </ModalActions>
        </div>
      )}
    </Modal>
  );
}
