"use client";
/* ============================================================
   Facturación — listado de facturas (View)
   Cada pago real (GET /payments/filter) queda registrado como una
   factura. El alcance de sedes consultadas depende del rol:
   superadmin (todo o lo elegido), owner (su empresa) o admin (su sede).
   Columnas: ID Factura · Cliente · Servicio · Fecha · Total
   Acciones: Ver (popup) · Descargar PDF
============================================================ */
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ROUTES } from "@/constants";
import { fmtFechaLarga } from "@/constants";
import {
  EmisorController,
  Factura,
  FacturasController,
  FiltroFacturasController,
} from "@/controllers/FacturacionControllers";
import { useData } from "@/hooks/useData";
import { usePaginacion } from "@/hooks/usePaginacion";
import { useRegion } from "@/context/RegionContext";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import Toolbar, { SearchBox, FilterDate, FilterGroup, FilterSelect, ToolbarActions } from "@/components/ui/Toolbar";
import DataTable from "@/components/ui/DataTable";
import StatCard, { StatGrid } from "@/components/ui/StatCard";
import StackedBar from "@/components/ui/StackedBar";
import Button, { IconButton } from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Icon from "@/components/ui/Icon";
import EmptyState from "@/components/ui/EmptyState";
import { PersonRow } from "@/components/ui/People";
import PlanProLock from "@/components/plan/PlanProLock";
import FacturaViewModal from "@/components/facturacion/FacturaViewModal";
import NuevaFacturaModal from "@/components/facturacion/NuevaFacturaModal";
import EnvioDianModal from "@/components/facturacion/EnvioDianModal";
import { descargarFacturaPdf } from "@/components/facturacion/facturaPdf";
import styles from "@/components/facturacion/facturacion.module.css";

export default function FacturacionPage() {
  const { t } = useI18n();
  const { locale } = useI18n();
  const { session } = useSession();
  const { pais, fmtMoneda, etiqueta } = useRegion();
  const { toast, confirm } = useUi();

  /* --- búsqueda libre (ID/Cliente/Servicio en una sola caja) + fecha --- */
  const [fQuery, setFQuery] = useState("");
  const [fFecha, setFFecha] = useState("");
  /* --- alcance por rol: empresa (solo superadmin) y sede (superadmin/owner) --- */
  const [fEmpresaId, setFEmpresaId] = useState("");
  const [fSedeId, setFSedeId] = useState("");
  /* Tickets (no van a la DIAN) o facturas. En /facturacion/facturas
     (menú «Facturas») la vista queda fija en facturas. */
  const soloFacturas = usePathname() === ROUTES.facturasDian;
  const [fTipoElegido, setFTipo] = useState<"" | "ticket" | "factura">("");
  const fTipo = soloFacturas ? "factura" : fTipoElegido;
  const [ver, setVer] = useState<Factura | null>(null);
  const [bajando, setBajando] = useState<string | null>(null);
  const [cobrando, setCobrando] = useState<string | null>(null);
  const [nuevaOpen, setNuevaOpen] = useState(false);
  /* Envío a la DIAN (solo en Facturas): facturas marcadas y las que se están enviando */
  const router = useRouter();
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set());
  const [enviando, setEnviando] = useState<Factura[] | null>(null);

  /* Opciones de los selectores de empresa/sede, según el rol de la sesión */
  const { data: empresasOpt } = useData(
    () => FiltroFacturasController.empresas(session),
    [session?.id, session?.role], []
  );
  const { data: sedesOpt } = useData(
    () => FiltroFacturasController.sedes(session, fEmpresaId),
    [session?.id, session?.role, session?.negocioId, fEmpresaId], []
  );

  /* Al cambiar de empresa (superadmin), la sede elegida deja de ser válida */
  useEffect(() => {
    setFSedeId("");
  }, [fEmpresaId]);

  /* Una factura por cada pago real (PaymentModule), acotado por rol */
  const { data: lista, loading, error, reload } = useData(
    () =>
      FacturasController.search(
        session,
        { q: fQuery, fecha: fFecha, empresaId: fEmpresaId, sedeId: fSedeId },
        locale,
        pais.moneda
      ),
    [session?.id, session?.negocioId, session?.sedeId, locale, pais.moneda, fQuery, fFecha, fEmpresaId, fSedeId],
    []
  );

  /* El layout ya bloquea Facturación si session.plan no es Pro, pero esa
     sesión puede quedar desactualizada (un superadmin le bajó el plan a la
     empresa mientras esta pantalla ya estaba abierta): el backend igual
     responde 403 (ver PlanProGuard/exigirPro) y, sin esto, se veía como
     "no hay facturas" en vez de avisar que se perdió el acceso a Pro. */
  const sinAccesoPro = !!error && error.includes("Bookmy CRM Pro");

  /* Tras añadir o quitar un adicional la lista se recarga con el total nuevo,
     pero la factura abierta en el popup es la copia anterior: se sustituye. */
  useEffect(() => {
    /* Por apiId: al pasar a factura cambia el número visible (T-12 → F-000001) */
    setVer((actual) => (actual ? lista.find((x) => x.apiId === actual.apiId) ?? actual : actual));
  }, [lista]);

  /* ¿El rol puede acotar por empresa/sede? (define qué selectores salen) */
  const hayFiltroEmpresa = session?.role === "superadmin" && empresasOpt.length > 0;
  const hayFiltroSede = (session?.role === "superadmin" || session?.role === "owner") && sedesOpt.length > 0;

  /* Datos de la empresa para la cabecera de la factura y del PDF */
  const { data: emisor } = useData(
    () => EmisorController.get(session),
    [session?.negocioId, session?.sedeId],
    null
  );

  /* Los KPIs y el PDF siguen mirando la lista COMPLETA: paginar es solo
     cómo se pinta la tabla, no cuántas facturas hay. */
  const listaTipo = useMemo(() => (fTipo ? lista.filter((f) => f.tipo === fTipo) : lista), [lista, fTipo]);
  const resumen = useMemo(() => FacturasController.resumen(listaTipo), [listaTipo]);

  /* Reparto del total en una barra apilada (MOTION_SPEC.md §6.10 y
     referencia 09), con los mismos tres estados que ya usan las filas.
     No calcula nada nuevo: parte de `resumen`, y lo que no está cobrado
     ni pendiente es lo anulado. Los tonos salen de tokens de la paleta. */
  const segmentos = useMemo(() => {
    const resto = Math.max(0, resumen.total - resumen.cobrado - resumen.pendiente);
    return [
      { id: "cobrado", valor: resumen.cobrado, label: t("factura.pagado"), texto: fmtMoneda(resumen.cobrado), tono: "green" as const },
      { id: "pendiente", valor: resumen.pendiente, label: t("factura.pendiente"), texto: fmtMoneda(resumen.pendiente), tono: "amber" as const },
      { id: "anulado", valor: resto, label: t("factura.cancelado"), texto: fmtMoneda(resto), tono: "neutral" as const },
    ];
  }, [resumen, t, fmtMoneda]);

  /* Facturación pasaba de cien filas en una sola página: scroll sin fin y,
     con la entrada escalonada de DataTable, varios segundos hasta la última. */
  const pagina = usePaginacion(listaTipo, {
    porPagina: 15,
    resetKey: `${fQuery}|${fFecha}|${fEmpresaId}|${fSedeId}|${fTipo}`,
  });

  /* Solo las facturas que aún no han ido a la DIAN se pueden marcar */
  const enviables = useMemo(
    () => listaTipo.filter((f) => f.tipo === "factura" && !f.envioDianId && typeof f.apiId === "number"),
    [listaTipo],
  );
  /* Lo marcado que ya no está en la lista (filtro, recarga) deja de contar */
  useEffect(() => {
    setMarcadas((prev) => {
      const validos = new Set(enviables.map((f) => f.apiId as number));
      const siguen = [...prev].filter((id) => validos.has(id));
      return siguen.length === prev.size ? prev : new Set(siguen);
    });
  }, [enviables]);
  const visiblesEnviables = pagina.visibles.filter((f) => enviables.includes(f));
  const todasMarcadas = visiblesEnviables.length > 0 && visiblesEnviables.every((f) => marcadas.has(f.apiId as number));
  const alternar = (id: number) =>
    setMarcadas((prev) => {
      const sig = new Set(prev);
      if (sig.has(id)) sig.delete(id); else sig.add(id);
      return sig;
    });
  const alternarTodas = () =>
    setMarcadas((prev) => {
      const sig = new Set(prev);
      for (const f of visiblesEnviables) {
        if (todasMarcadas) sig.delete(f.apiId as number); else sig.add(f.apiId as number);
      }
      return sig;
    });
  const enviarMarcadas = () => {
    const lista = enviables.filter((f) => marcadas.has(f.apiId as number));
    if (!lista.length) { toast(t("dian.ningunaSeleccionada"), "error"); return; }
    setEnviando(lista);
  };

  const textosPdf = () => ({
    factura: t("facturacion.panelTitle"),
    emitida: t("facturacion.emitida"),
    receptor: t("facturacion.receptor"),
    concepto: t("facturacion.concepto"),
    cantidad: t("facturacion.cantidad"),
    precio: t("facturacion.precio"),
    subtotal: t("facturacion.subtotal"),
    total: t("gastos.total"),
    estado: t("common.state"),
    reserva: t("facturacion.reserva"),
    sede: t("facturacion.sede"),
    nit: etiqueta("fiscal"),
    servicio: t("common.service"),
    fecha: t("common.date"),
    cliente: t("common.client"),
    metodoPago: t("common.price"),
    profesional: t("common.specialist"),
    pie: t("facturacion.panelTitle"),
  });

  const descargar = async (f: Factura) => {
    setBajando(f.id);
    try {
      const doc = t(f.tipo === "factura" ? "facturacion.docFactura" : "facturacion.docTicket");
      /* Emisor de la sede del ticket (su empresa y su logo) */
      const emisorTicket = await EmisorController.get(session, f.sedeId);
      await descargarFacturaPdf(f, emisorTicket, { ...textosPdf(), factura: doc, pie: doc }, { locale: pais.locale, decimales: pais.decimalesMoneda });
      toast(t("facturacion.pdfListo"), "success");
    } catch {
      toast(t("facturacion.pdfError"), "error");
    } finally {
      setBajando(null);
    }
  };

  /* Pendiente → Pagado, con confirmación: no tiene vuelta atrás desde aquí */
  const marcarPagado = (f: Factura) => {
    if (!f.apiId) return;
    confirm({
      title: t("facturacion.marcarPagadoTitulo", { id: f.id }),
      message: t("facturacion.marcarPagadoTexto", { total: fmtMoneda(f.total), cliente: f.cliente }),
      confirmLabel: t("facturacion.marcarPagado"),
      onConfirm: async () => {
        setCobrando(f.id);
        try {
          await FacturasController.marcarPagado(f.apiId!);
          toast(t("facturacion.marcadoPagado", { id: f.id }), "success");
          await reload();
        } catch (e) {
          toast(e instanceof Error ? e.message : t("common.error"), "error");
        } finally {
          setCobrando(null);
        }
      },
    });
  };

  if (sinAccesoPro) {
    return <PlanProLock modulo="facturacion" />;
  }

  return (
    <>
      <StatGrid>
        <StatCard
          color="teal" icon={<Icon name="invoice" />}
          label={t("facturacion.statEmitidas")} count={resumen.emitidas}
          footer={t("facturacion.delPeriodo")}
        />
        <StatCard
          color="blue" icon={<Icon name="dollar" />}
          label={t("facturacion.statFacturado")} count={resumen.total} format={fmtMoneda}
          footer={t("facturacion.delPeriodo")}
        />
        <StatCard
          color="green" icon={<Icon name="circle-check" />}
          label={t("facturacion.statCobrado")} count={resumen.cobrado} format={fmtMoneda}
          footer={t("facturacion.delPeriodo")}
        />
        <StatCard
          color="amber" icon={<Icon name="clock" />}
          label={t("facturacion.statPendiente")} count={resumen.pendiente} format={fmtMoneda}
          footer={t("facturacion.delPeriodo")}
        />
      </StatGrid>

      <Panel>
        <PanelHead
          title={soloFacturas ? t("facturacion.facturas") : t("facturacion.panelTitle")}
          sub={t("facturacion.panelSub")}
        />

        {/* Cómo se reparte lo facturado, por segmentos: se llenan de
            izquierda a derecha, uno tras otro, como en la referencia 09. */}
        <StackedBar
          segmentos={segmentos}
          total={resumen.total}
          aria-label={t("facturacion.statFacturado")}
        />

        {/* Filtros en una sola fila para no gastar alto: búsqueda libre
            (ID, cliente o servicio), ámbito empresa/sede según el rol y
            fecha. La caja de búsqueda va en modo compacto y absorbe el
            espacio sobrante de la fila. */}
        <Toolbar>
          <FilterGroup>
            <SearchBox
              compact
              value={fQuery}
              onChange={setFQuery}
              placeholder={t("facturacion.filterQuery")}
            />
            {hayFiltroEmpresa && (
              <FilterSelect
                value={fEmpresaId}
                onChange={setFEmpresaId}
                icon="building"
                label={t("facturacion.filterEmpresa")}
                options={[
                  { value: "", label: t("facturacion.filterEmpresa") },
                  ...empresasOpt.map((e) => ({ value: e.id, label: e.nombre })),
                ]}
              />
            )}
            {hayFiltroSede && (
              <FilterSelect
                value={fSedeId}
                onChange={setFSedeId}
                icon="mapPin"
                label={t("facturacion.filterSede")}
                options={[
                  { value: "", label: t("facturacion.filterSede") },
                  ...sedesOpt.map((s) => ({ value: s.id, label: s.nombre })),
                ]}
              />
            )}
            {!soloFacturas && <FilterSelect
              value={fTipo}
              onChange={(v) => setFTipo(v as "" | "ticket" | "factura")}
              icon="invoice"
              label={t("facturacion.filterTipo")}
              options={[
                { value: "", label: t("facturacion.filterTipo") },
                { value: "ticket", label: t("facturacion.tickets") },
                { value: "factura", label: t("facturacion.facturas") },
              ]}
            />}
            <FilterDate value={fFecha} onChange={setFFecha} label={t("common.date")} />
          </FilterGroup>
          <ToolbarActions>
            {soloFacturas && (
              <Button variant="ghost" onClick={enviarMarcadas} disabled={marcadas.size === 0}>
                <Icon name="send" width={16} height={16} />
                {marcadas.size ? t("dian.enviarN", { n: marcadas.size }) : t("dian.enviar")}
              </Button>
            )}
            <Button onClick={() => setNuevaOpen(true)}>{t("facturacion.nuevaFactura")}</Button>
          </ToolbarActions>
        </Toolbar>

        {listaTipo.length === 0 ? (
          <EmptyState
            icon="invoice"
            title={loading ? t("facturacion.panelTitle") : t("facturacion.emptyTitle")}
            message={loading ? undefined : t("facturacion.emptyMsg")}
          />
        ) : (
          <DataTable
            paginacion={pagina}
            resetKey={`${fQuery}|${fFecha}|${fEmpresaId}|${fSedeId}|${fTipo}|${pagina.pagina}`}
            headers={[
              ...(soloFacturas
                ? [
                    <input
                      key="todas"
                      type="checkbox"
                      className={styles.dianCheck}
                      checked={todasMarcadas}
                      disabled={visiblesEnviables.length === 0}
                      onChange={alternarTodas}
                      aria-label={t("dian.seleccionarTodas")}
                    />,
                  ]
                : []),
              t("facturacion.idFactura"),
              t("facturacion.tipo"),
              t("common.client"),
              t("facturacion.servicio"),
              t("common.date"),
              t("gastos.total"),
              t("common.state"),
              ...(soloFacturas ? [t("dian.columna")] : []),
              t("common.actions"),
            ]}
          >
            {pagina.visibles.map((f) => (
              <tr key={f.id}>
                {soloFacturas && (
                  <td>
                    <input
                      type="checkbox"
                      className={styles.dianCheck}
                      checked={typeof f.apiId === "number" && marcadas.has(f.apiId)}
                      disabled={!enviables.includes(f)}
                      onChange={() => typeof f.apiId === "number" && alternar(f.apiId)}
                      aria-label={t("dian.seleccionar", { id: f.id })}
                    />
                  </td>
                )}
                <td><b>{f.id}</b></td>
                <td>
                  <Badge kind={f.tipo === "factura" ? "activo" : "inactivo"}>
                    {t(f.tipo === "factura" ? "facturacion.docFactura" : "facturacion.docTicket")}
                  </Badge>
                </td>
                <td><PersonRow name={f.cliente} photo={f.clienteFoto} /></td>
                <td>{f.servicio}</td>
                <td>{fmtFechaLarga(f.fecha)}</td>
                <td><b>{fmtMoneda(f.total)}</b></td>
                <td>
                  <Badge kind={f.estado === "pagado" ? "pagado" : f.estado === "cancelado" ? "cancelado" : "pendiente"}>
                    {t(`factura.${f.estado}`)}
                  </Badge>
                </td>
                {soloFacturas && (
                  <td>
                    <span className={f.envioDianId ? styles.dianOk : styles.dianNo}>
                      {f.envioDianId ? t("dian.enviada") : t("dian.sinEnviar")}
                    </span>
                  </td>
                )}
                <td>
                  <div className={styles.rowActions}>
                    {f.estado === "pendiente" && f.apiId && (
                      <Button variant="ghost" size="sm" onClick={() => marcarPagado(f)} disabled={cobrando === f.id}>
                        <Icon name="check" width={14} height={14} /> {t("facturacion.pagadoCorto")}
                      </Button>
                    )}
                    {soloFacturas && enviables.includes(f) && (
                      <IconButton
                        onClick={() => setEnviando([f])}
                        title={t("dian.enviarUna")}
                        aria-label={`${t("dian.enviarUna")} ${f.id}`}
                      >
                        <Icon name="send" />
                      </IconButton>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => setVer(f)}>
                      {t("common.view")}
                    </Button>
                    <IconButton
                      onClick={() => descargar(f)}
                      disabled={bajando === f.id}
                      title={t("facturacion.descargarPdf")}
                      aria-label={`${t("facturacion.descargarPdf")} ${f.id}`}
                    >
                      <Icon name="download" />
                    </IconButton>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Panel>

      {/* Popup: ver factura, imprimir y descargar PDF */}
      <FacturaViewModal factura={ver} onClose={() => setVer(null)} onActualizada={() => reload()} />

      {/* Envío a la DIAN: escena animada y, al terminar, el grupo creado */}
      <EnvioDianModal
        facturas={enviando}
        fmtMoneda={fmtMoneda}
        onClose={() => setEnviando(null)}
        onEnviado={() => { setMarcadas(new Set()); void reload(); }}
        onVerElectronicas={() => { setEnviando(null); router.push(ROUTES.facturasElectronicas); }}
      />

      {/* Alta manual: para lo que no nace de una reserva por el asistente */}
      <NuevaFacturaModal
        open={nuevaOpen}
        onClose={() => setNuevaOpen(false)}
        session={session}
        onCreated={() => { setNuevaOpen(false); void reload(); }}
      />
    </>
  );
}
