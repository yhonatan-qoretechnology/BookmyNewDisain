"use client";
/* ============================================================
   Stock · Insumos — control de inventario (View)
   ------------------------------------------------------------
   Dos vistas según el rol:

   · superadmin / owner → visión global del negocio
       Catálogo de insumos · Stock por sede · Solicitudes
   · admin (usuario de sede) → solo su sede
       Stock de su sede · Sus solicitudes de reposición

   El flujo de reposición es: la sede solicita → la administración
   aprueba → las unidades aprobadas entran al stock de esa sede.

   La ficha de cada insumo (InsumoModal) lleva también lo que enseña
   la web del negocio: publicarlo, descripciones, fotos…
============================================================ */
import { useCallback, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { SPRING } from "@/components/animations";
import type { Insumo, SolicitudInventario, StockItem } from "@/models";
import { StockController, cantidadDe, nivelDe } from "@/controllers/StockController";
import { fotoUrl } from "@/constants";
import { useData } from "@/hooks/useData";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import InsumoModal from "@/components/stock/InsumoModal";
import TiendasOnline from "@/components/stock/TiendasOnline";
import Panel from "@/components/ui/Panel";
import Toolbar, { SearchBox, ToolbarActions } from "@/components/ui/Toolbar";
import Tabs from "@/components/ui/Tabs";
import DataTable, { PriceCell } from "@/components/ui/DataTable";
import Badge, { Tag } from "@/components/ui/Badge";
import Button, { IconButton } from "@/components/ui/Button";
import { SkTable } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import Modal, { ModalTitle, ModalText, ModalActions, Field } from "@/components/ui/Modal";
import styles from "./stock.module.css";

/** Estado de solicitud → badge del design system */
const BADGE_SOLICITUD = {
  pendiente: "pendiente",
  aprobada: "atendida",
  rechazada: "cancelado",
} as const;

/* ── Barra de nivel de existencias ───────────────────────── */
function NivelBar({ stock, max }: { stock: number; max: number }) {
  const reduce = useReducedMotion();
  const nivel = nivelDe(stock, max);
  const pct = max > 0 ? Math.min((stock / max) * 100, 100) : 0;
  return (
    <div className={styles.barTrack}>
      {/* Al reponer, la barra crece hasta el nuevo nivel: el cambio de
          existencias se ve, en lugar de aparecer ya hecho. */}
      <motion.div
        className={`${styles.barFill} ${nivel !== "ok" ? styles[nivel] : ""}`}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={reduce ? { duration: 0 } : SPRING}
      />
    </div>
  );
}

/* ── Miniatura de la foto principal en el catálogo ───────── */
function Miniatura({ ruta }: { ruta?: string }) {
  /* Una foto que ya no existe deja el hueco, no el icono roto */
  const [fallo, setFallo] = useState(false);
  const src = fallo ? null : fotoUrl(ruta);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={styles.thumb}
      src={src}
      alt=""
      width={40}
      height={40}
      loading="lazy"
      onError={() => setFallo(true)}
    />
  ) : (
    <span className={styles.thumb} aria-hidden>
      <Icon name="image" width={18} height={18} />
    </span>
  );
}

/* ── Celda "8 / 30 ud" con aviso de nivel crítico ────────── */
function StockCell({ item, criticoLabel }: { item: StockItem; criticoLabel: string }) {
  return (
    <div className={styles.stockCell}>
      <span className={styles.stockCount}>
        {item.stock} / {item.max} {item.insumo.unidad}
      </span>
      {nivelDe(item.stock, item.max) === "critico" && (
        <Badge kind="cancelado">{criticoLabel}</Badge>
      )}
    </div>
  );
}

/* ── Tarjeta de solicitud ────────────────────────────────── */
function SolicitudCard({
  solicitud,
  nombreInsumo,
  mostrarSede,
  onAprobar,
  onRechazar,
}: {
  solicitud: SolicitudInventario;
  nombreInsumo: (id: string) => string;
  mostrarSede: boolean;
  onAprobar?: (id: string) => void;
  onRechazar?: (id: string) => void;
}) {
  const { t } = useI18n();
  const pendiente = solicitud.estado === "pendiente";
  /* El id del backend es un número correlativo: con la almohadilla se lee
     como el nº de pedido que es, y no como una cifra suelta. */
  const codigo = `#${solicitud.id}`;
  return (
    <article className={styles.solCard}>
      <div className={styles.solHead}>
        <div>
          <h4>
            {mostrarSede ? solicitud.sedeNombre : codigo}
            <Badge kind={BADGE_SOLICITUD[solicitud.estado]}>
              {t(`stock.estado.${solicitud.estado}`)}
            </Badge>
          </h4>
          <small>
            {mostrarSede
              ? t("stock.requestedBy", { nombre: solicitud.solicitanteNombre, fecha: solicitud.fecha })
              : t("stock.sentOn", { fecha: solicitud.fecha })}
          </small>
        </div>
        {mostrarSede && <b className={styles.solId}>{codigo}</b>}
      </div>

      {solicitud.notas && <div className={styles.solNotes}>{solicitud.notas}</div>}

      <div className={styles.solItems}>
        {solicitud.items.map((it) => (
          <div key={it.insumoId} className={styles.solItemRow}>
            <Icon name="box" width={16} height={16} />
            <span className={styles.solItemName}>
              {it.insumoNombre || nombreInsumo(it.insumoId)}
            </span>
            <span className={styles.solQty}>×{it.cantidad}</span>
          </div>
        ))}
      </div>

      {pendiente && onAprobar && onRechazar && (
        <div className={styles.solActions}>
          <Button size="sm" onClick={() => onAprobar(solicitud.id)}>
            {t("stock.approve")}
          </Button>
          <Button size="sm" variant="danger" onClick={() => onRechazar(solicitud.id)}>
            {t("stock.reject")}
          </Button>
        </div>
      )}
    </article>
  );
}

export default function StockPage() {
  const { session } = useSession();
  const { t } = useI18n();
  const { toast, confirm } = useUi();

  /* superadmin y dueño ven todas las sedes; el usuario de sede, la suya */
  const esGlobal = session?.role === "superadmin" || session?.role === "owner";

  const [tab, setTab] = useState(esGlobal ? "catalogo" : "mi-stock");
  const [buscarCatalogo, setBuscarCatalogo] = useState("");
  const [buscarStock, setBuscarStock] = useState("");

  const { data: sedes } = useData(() => StockController.getSedes(session), [session?.negocioId], []);
  const { data: catalogo, loading: cargandoCatalogo, reload: reloadCatalogo } = useData(
    () => StockController.getCatalogo(session, buscarCatalogo),
    [session?.negocioId, buscarCatalogo],
    []
  );
  const { data: solicitudes, loading: cargandoSolicitudes, reload: reloadSolicitudes } = useData(
    () => (esGlobal
      ? StockController.getSolicitudes(session)
      : StockController.getSolicitudesPorSede(session, session?.sedeId || "")),
    [esGlobal, session?.negocioId, session?.sedeId],
    []
  );

  /* Existencias: todas las sedes (global) o solo la propia */
  const sedesVisibles = useMemo(
    () => (esGlobal ? sedes : sedes.filter((s) => s.id === session?.sedeId)),
    [esGlobal, sedes, session?.sedeId]
  );
  const [stockVersion, setStockVersion] = useState(0);
  const { data: stockPorSede } = useData(
    async () => {
      const filas = await Promise.all(
        sedesVisibles.map(async (s) => ({
          sede: s,
          items: await StockController.getStockSede(session, s.id),
        }))
      );
      return filas;
    },
    [sedesVisibles, stockVersion],
    []
  );

  /* Existencias de la sede propia. El buscador recorta aquí y no en la
     petición: el modal de solicitud necesita el stock de TODOS los
     insumos, y así escribir no dispara una llamada por tecla. */
  const misItems = useMemo(() => {
    const items = stockPorSede[0]?.items ?? [];
    const q = buscarStock.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) =>
      `${it.insumo.nombre} ${it.insumo.categoria}`.toLowerCase().includes(q)
    );
  }, [stockPorSede, buscarStock]);

  const pendientes = solicitudes.filter((s) => s.estado === "pendiente").length;
  /* Respaldo para las líneas antiguas que no traen el nombre; ojo, el
     catálogo viene filtrado por el buscador, así que solo sirve de apaño. */
  const nombreInsumo = useCallback(
    (id: string) => catalogo.find((i) => i.id === id)?.nombre || "—",
    [catalogo]
  );
  const refrescarStock = () => setStockVersion((v) => v + 1);

  /* ── Ficha de insumo: alta y edición (catálogo global) ──── */
  /* `version` vuelve a montar la ficha en cada apertura: arranca limpia
     (o con el insumo elegido) sin cortar la animación de cierre. */
  const [ficha, setFicha] = useState<{ abierta: boolean; insumo: Insumo | null; version: number }>(
    { abierta: false, insumo: null, version: 0 }
  );
  const abrirFicha = (insumo: Insumo | null) =>
    setFicha((f) => ({ abierta: true, insumo, version: f.version + 1 }));
  const cerrarFicha = () => setFicha((f) => ({ ...f, abierta: false }));
  const fichaGuardada = async () => {
    await reloadCatalogo();
    refrescarStock();
  };

  const eliminarInsumo = (insumo: Insumo) => {
    confirm({
      title: t("stock.deleteTitle"),
      message: t("stock.deleteMsg", { nombre: insumo.nombre }),
      confirmLabel: t("common.delete"),
      onConfirm: () => {
        void StockController.removeInsumo(session, insumo.id)
          .then(async () => {
            await reloadCatalogo();
            refrescarStock();
            toast(t("stock.insumoDeleted"), "success");
          })
          .catch((e: unknown) =>
            toast(e instanceof Error ? e.message : t("common.error"), "error")
          );
      },
    });
  };

  /* ── Reposición directa (vista global) ──────────────────── */
  const reponer = async (sedeId: string, insumoId: string) => {
    try {
      await StockController.ajustarStock(session, sedeId, insumoId, 5);
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
      return;
    }
    refrescarStock();
    toast(t("stock.stockUpdated"), "success");
  };

  /* ── Ajuste exacto de existencias y objetivo (vista global) ── */
  const [ajuste, setAjuste] = useState<{ sede: { id: string; nombre: string }; item: StockItem } | null>(null);
  const [ajusteAbierto, setAjusteAbierto] = useState(false);
  const [ajusteStock, setAjusteStock] = useState("");
  const [ajusteMax, setAjusteMax] = useState("");
  const [ajustando, setAjustando] = useState(false);

  const abrirAjuste = (sede: { id: string; nombre: string }, item: StockItem) => {
    setAjuste({ sede, item });
    setAjusteStock(String(item.stock));
    setAjusteMax(String(item.max));
    setAjusteAbierto(true);
  };

  const guardarAjuste = async () => {
    if (!ajuste || ajustando) return;
    const stock = cantidadDe(ajusteStock);
    const max = cantidadDe(ajusteMax);
    if (stock === null || max === null) {
      toast(t("stock.adjustInvalid"), "error");
      return;
    }
    setAjustando(true);
    try {
      await StockController.fijarStock(session, ajuste.sede.id, ajuste.item.insumoId, {
        stock,
        /* El objetivo solo viaja si se ha cambiado: el que se ve puede ser
           el máximo por defecto del insumo, y mandarlo lo dejaría fijado en
           la sede sin que nadie lo haya pedido. */
        ...(max !== ajuste.item.max ? { max } : {}),
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
      return;
    } finally {
      setAjustando(false);
    }
    setAjusteAbierto(false);
    refrescarStock();
    toast(t("stock.stockUpdated"), "success");
  };

  /* ── Solicitud de inventario (usuario de sede) ──────────── */
  const [solicitarOpen, setSolicitarOpen] = useState(false);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [notas, setNotas] = useState("");

  const abrirSolicitud = () => {
    setCantidades({});
    setNotas("");
    setSolicitarOpen(true);
  };

  const cambiarCantidad = (insumoId: string, delta: number) =>
    setCantidades((prev) => ({
      ...prev,
      [insumoId]: Math.max(0, (prev[insumoId] || 0) + delta),
    }));

  const enviarSolicitud = async () => {
    const items = Object.entries(cantidades).map(([insumoId, cantidad]) => ({ insumoId, cantidad }));
    try {
      await StockController.crearSolicitud(session, items, notas);
    } catch (e) {
      /* "SIN_ITEMS" lo lanza el controlador antes de llamar al API: ese
         caso tiene su propio aviso, el resto llega del backend. */
      const msg = e instanceof Error && e.message !== "SIN_ITEMS"
        ? e.message
        : t("stock.requestEmpty");
      toast(msg, "error");
      return;
    }
    setSolicitarOpen(false);
    await reloadSolicitudes();
    setTab("mis-sol");
    toast(t("stock.requestSent"), "success");
  };

  /* ── Moderación de solicitudes (vista global) ───────────── */
  const aprobar = async (id: string) => {
    try {
      await StockController.aprobarSolicitud(session, id);
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
      return;
    }
    await reloadSolicitudes();
    refrescarStock();
    toast(t("stock.requestApproved"), "success");
  };

  const rechazar = (id: string) => {
    confirm({
      title: t("stock.rejectTitle"),
      message: t("stock.rejectMsg"),
      confirmLabel: t("stock.reject"),
      onConfirm: () => {
        void StockController.rechazarSolicitud(session, id)
          .then(async () => {
            await reloadSolicitudes();
            toast(t("stock.requestRejected"), "success");
          })
          .catch((e: unknown) =>
            toast(e instanceof Error ? e.message : t("common.error"), "error")
          );
      },
    });
  };

  /* ── Pestañas según rol ─────────────────────────────────── */
  const tabs = esGlobal
    ? [
        { id: "catalogo", label: t("stock.tabCatalogo") },
        { id: "stock", label: t("stock.tabStock") },
        {
          id: "solicitudes",
          label: (
            <>
              {t("stock.tabSolicitudes")}
              {pendientes > 0 && <span className={styles.tabBadge}>{pendientes}</span>}
            </>
          ),
        },
        /* Qore: Amazon / eBay. Solo dueño y superadmin conectan cuentas. */
        { id: "tiendas", label: t("stock.tabTiendas") },
      ]
    : [
        { id: "mi-stock", label: t("stock.tabMiStock", { sede: session?.sedeName || "—" }) },
        { id: "mis-sol", label: t("stock.tabMisSolicitudes") },
      ];

  /* Una sede sin asignar no puede operar sobre existencias */
  if (!esGlobal && !session?.sedeId) {
    return (
      <Panel>
        <EmptyState icon="box" title={t("stock.noBranchTitle")} message={t("stock.noBranchMsg")} />
      </Panel>
    );
  }

  return (
    <>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      {tab === "tiendas" && esGlobal && <TiendasOnline />}

      {/* ══ Catálogo global de insumos (superadmin / dueño) ══ */}
      {tab === "catalogo" && (
        <>
          <Toolbar>
            <SearchBox
              value={buscarCatalogo}
              onChange={setBuscarCatalogo}
              placeholder={t("stock.searchPlaceholder")}
            />
            <ToolbarActions>
              <Button onClick={() => abrirFicha(null)}>{t("stock.newInsumo")}</Button>
            </ToolbarActions>
          </Toolbar>
          <Panel>
            {cargandoCatalogo && catalogo.length === 0 ? (
              <SkTable cols={6} rows={6} person={-1} />
            ) : catalogo.length === 0 ? (
              /* Vacío por buscar y vacío por no haber nada son dos cosas
                 distintas: decirle "sin resultados" a quien aún no ha
                 dado de alta su primer insumo no le explica nada. */
              buscarCatalogo.trim() ? (
                <EmptyState
                  icon="search"
                  title={t("stock.noResultsTitle")}
                  message={t("stock.noResultsMsg", { term: buscarCatalogo.trim() })}
                />
              ) : (
                <EmptyState icon="box" title={t("stock.emptyCatalogTitle")} message={t("stock.emptyCatalogMsg")} />
              )
            ) : (
              <DataTable
                headers={[
                  t("stock.product"), t("common.category"), t("stock.unit"),
                  t("stock.refPrice"), "",
                ]}
              >
                {catalogo.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <div className={styles.productCell}>
                        <Miniatura key={i.imagenes[0] ?? ""} ruta={i.imagenes[0]} />
                        <span className={styles.productName}>
                          <b>{i.nombre}</b>
                          {i.publicadoWeb && <Badge kind="activo">{t("stock.webBadge")}</Badge>}
                        </span>
                      </div>
                    </td>
                    <td><Tag>{i.categoria}</Tag></td>
                    <td>{i.unidad}</td>
                    <PriceCell value={i.precioRef} />
                    <td className={styles.rowEnd}>
                      <div className={styles.rowActions}>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t("stock.editAria", { nombre: i.nombre })}
                          onClick={() => abrirFicha(i)}
                        >
                          {t("common.edit")}
                        </Button>
                        {/* Eliminar es exclusivo del superadmin */}
                        {session?.role === "superadmin" && (
                          <IconButton
                            danger
                            aria-label={t("stock.deleteAria", { nombre: i.nombre })}
                            onClick={() => eliminarInsumo(i)}
                          >
                            <Icon name="trash" />
                          </IconButton>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </DataTable>
            )}
          </Panel>
        </>
      )}

      {/* ══ Existencias por sede (superadmin / dueño) ══ */}
      {tab === "stock" && (
        sedesVisibles.length === 0 ? (
          <Panel>
            <EmptyState icon="mapPin" title={t("stock.noSedesTitle")} message={t("stock.noSedesMsg")} />
          </Panel>
        ) : (
          stockPorSede.map(({ sede, items }) => (
            <div key={sede.id} className={styles.sedeGroup}>
              <h3 className={styles.sedeTitle}>
                {sede.nombre}
                <Badge kind="activo">{t("stock.branchActive")}</Badge>
              </h3>
              <Panel>
                {/* Esta pestaña no tiene buscador: si no hay filas es que el
                    catálogo está vacío, no que la búsqueda no encuentre. */}
                {items.length === 0 ? (
                  <EmptyState icon="box" title={t("stock.emptyStockTitle")} message={t("stock.emptyStockMsg")} />
                ) : (
                  <DataTable
                    headers={[
                      t("stock.product"), t("common.category"),
                      t("stock.stock"), t("stock.level"), "",
                    ]}
                  >
                    {items.map((it) => (
                      <tr key={it.insumoId}>
                        <td><b>{it.insumo.nombre}</b></td>
                        <td><Tag>{it.insumo.categoria}</Tag></td>
                        <td><StockCell item={it} criticoLabel={t("stock.critical")} /></td>
                        <td><NivelBar stock={it.stock} max={it.max} /></td>
                        <td className={styles.rowEnd}>
                          <div className={styles.rowActions}>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={t("stock.adjustAria", { nombre: it.insumo.nombre, sede: sede.nombre })}
                              onClick={() => abrirAjuste(sede, it)}
                            >
                              {t("stock.adjust")}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void reponer(sede.id, it.insumoId)}
                              disabled={it.stock >= it.max}
                            >
                              {t("stock.restock")}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </DataTable>
                )}
              </Panel>
            </div>
          ))
        )
      )}

      {/* ══ Solicitudes recibidas (superadmin / dueño) ══ */}
      {tab === "solicitudes" && (
        cargandoSolicitudes && solicitudes.length === 0 ? (
          <Panel><SkTable cols={5} rows={6} person={-1} /></Panel>
        ) : solicitudes.length === 0 ? (
          <Panel>
            <EmptyState icon="box" title={t("stock.emptyRequestsTitle")} message={t("stock.emptyRequestsMsg")} />
          </Panel>
        ) : (
          solicitudes.map((sol) => (
            <SolicitudCard
              key={sol.id}
              solicitud={sol}
              nombreInsumo={nombreInsumo}
              mostrarSede
              onAprobar={(id) => void aprobar(id)}
              onRechazar={rechazar}
            />
          ))
        )
      )}

      {/* ══ Stock de mi sede (usuario de sede) ══ */}
      {tab === "mi-stock" && (
        <>
          <Toolbar>
            <SearchBox
              value={buscarStock}
              onChange={setBuscarStock}
              placeholder={t("stock.searchPlaceholder")}
            />
            <ToolbarActions>
              {/* Sin catálogo no hay nada que pedir: el modal saldría vacío. */}
              <Button onClick={abrirSolicitud} disabled={catalogo.length === 0}>
                {t("stock.requestInventory")}
              </Button>
            </ToolbarActions>
          </Toolbar>
          <Panel>
            {misItems.length === 0 ? (
              buscarStock.trim() ? (
                <EmptyState
                  icon="search"
                  title={t("stock.noResultsTitle")}
                  message={t("stock.noResultsMsg", { term: buscarStock.trim() })}
                />
              ) : (
                <EmptyState
                  icon="box"
                  title={t("stock.emptyBranchStockTitle")}
                  message={t("stock.emptyBranchStockMsg")}
                />
              )
            ) : (
              <DataTable
                headers={[t("stock.product"), t("common.category"), t("stock.currentStock"), t("stock.level")]}
              >
                {misItems.map((it) => (
                  <tr key={it.insumoId}>
                    <td><b>{it.insumo.nombre}</b></td>
                    <td><Tag>{it.insumo.categoria}</Tag></td>
                    <td><StockCell item={it} criticoLabel={t("stock.critical")} /></td>
                    <td><NivelBar stock={it.stock} max={it.max} /></td>
                  </tr>
                ))}
              </DataTable>
            )}
          </Panel>
        </>
      )}

      {/* ══ Mis solicitudes (usuario de sede) ══ */}
      {tab === "mis-sol" && (
        cargandoSolicitudes && solicitudes.length === 0 ? (
          <Panel><SkTable cols={5} rows={6} person={-1} /></Panel>
        ) : solicitudes.length === 0 ? (
          <Panel>
            <EmptyState icon="box" title={t("stock.emptyRequestsTitle")} message={t("stock.emptyMyRequestsMsg")} />
          </Panel>
        ) : (
          solicitudes.map((sol) => (
            <SolicitudCard
              key={sol.id}
              solicitud={sol}
              nombreInsumo={nombreInsumo}
              mostrarSede={false}
            />
          ))
        )
      )}

      {/* ── Ficha de insumo: alta y edición ── */}
      <InsumoModal
        key={ficha.version}
        open={ficha.abierta}
        insumo={ficha.insumo}
        onClose={cerrarFicha}
        onGuardado={fichaGuardada}
      />

      {/* ── Modal: ajustar existencias de una sede ── */}
      <Modal open={ajusteAbierto} onClose={() => setAjusteAbierto(false)}>
        <ModalTitle>{t("stock.adjustTitle")}</ModalTitle>
        <ModalText>
          {t("stock.adjustSub", { nombre: ajuste?.item.insumo.nombre ?? "", sede: ajuste?.sede.nombre ?? "" })}
        </ModalText>
        <Field
          label={t("stock.adjustStock", { unidad: ajuste?.item.insumo.unidad ?? "" })}
          htmlFor="aj-stock"
          hint={t("stock.adjustStockHint")}
        >
          <input
            id="aj-stock"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={ajusteStock}
            onChange={(e) => setAjusteStock(e.target.value)}
          />
        </Field>
        <Field
          label={t("stock.adjustMax", { unidad: ajuste?.item.insumo.unidad ?? "" })}
          htmlFor="aj-max"
          hint={t("stock.adjustMaxHint")}
        >
          <input
            id="aj-max"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={ajusteMax}
            onChange={(e) => setAjusteMax(e.target.value)}
          />
        </Field>
        <ModalActions>
          <Button variant="ghost" block onClick={() => setAjusteAbierto(false)}>{t("common.cancel")}</Button>
          <Button block onClick={() => void guardarAjuste()} disabled={ajustando}>
            {ajustando ? t("common.saving") : t("common.save")}
          </Button>
        </ModalActions>
      </Modal>

      {/* ── Modal: solicitar inventario ── */}
      <Modal open={solicitarOpen} onClose={() => setSolicitarOpen(false)} maxWidth={520}>
        <ModalTitle>{t("stock.requestTitle")}</ModalTitle>
        <ModalText>{t("stock.requestSub")}</ModalText>
        <div className={styles.requestList}>
          {catalogo.map((i) => {
            const actual = stockPorSede[0]?.items.find((it) => it.insumoId === i.id);
            return (
              <div key={i.id} className={styles.requestRow}>
                <div>
                  <div className={styles.insumoName}>{i.nombre}</div>
                  <div className={styles.insumoCat}>
                    {i.categoria} · {t("stock.currentStockShort", {
                      n: actual?.stock ?? 0,
                      unidad: i.unidad,
                    })}
                  </div>
                </div>
                <div className={styles.stepper}>
                  <button
                    type="button"
                    onClick={() => cambiarCantidad(i.id, -1)}
                    aria-label={t("stock.decrease", { nombre: i.nombre })}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min="0"
                    value={cantidades[i.id] || 0}
                    onChange={(e) =>
                      setCantidades((prev) => ({
                        ...prev,
                        [i.id]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    aria-label={t("stock.quantity", { nombre: i.nombre })}
                  />
                  <button
                    type="button"
                    onClick={() => cambiarCantidad(i.id, 1)}
                    aria-label={t("stock.increase", { nombre: i.nombre })}
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <Field label={t("stock.notesLabel")} htmlFor="sol-notas">
          <input
            id="sol-notas"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder={t("stock.notesPlaceholder")}
          />
        </Field>
        <ModalActions>
          <Button variant="ghost" block onClick={() => setSolicitarOpen(false)}>{t("common.cancel")}</Button>
          <Button block onClick={() => void enviarSolicitud()}>{t("stock.sendRequest")}</Button>
        </ModalActions>
      </Modal>
    </>
  );
}
