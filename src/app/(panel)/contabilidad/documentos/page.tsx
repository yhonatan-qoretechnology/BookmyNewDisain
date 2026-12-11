"use client";
/* ============================================================
   Contabilidad · Centro documental (View)
   ------------------------------------------------------------
   Contratos, facturas, comprobantes y demás papeles del negocio.
   - Buscar por título, tercero, número, archivo o etiqueta
   - Filtrar por tipo y por vencimiento
   - Papelera: borrar no borra; se recupera o se elimina del todo
   La lista se filtra y se pagina en el backend (ver el controller).
============================================================ */
import { useEffect, useState } from "react";
import { fmtFechaLarga } from "@/constants";
import { FiltroFacturasController } from "@/controllers/FacturacionControllers";
import {
  Documento,
  DocumentosController,
  PAGINA_VACIA,
  TIPOS_DOCUMENTO,
  TipoDocumento,
  estadoVencimiento,
  extensionDe,
  fmtTamano,
} from "@/controllers/ContabilidadController";
import { useData } from "@/hooks/useData";
import { useRegion } from "@/context/RegionContext";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import Toolbar, { SearchBox, FilterSelect, FilterGroup, ToolbarActions } from "@/components/ui/Toolbar";
import DataTable from "@/components/ui/DataTable";
import StatCard, { StatGrid } from "@/components/ui/StatCard";
import Badge, { Tag } from "@/components/ui/Badge";
import Button, { IconButton } from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { SkTable } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import DocumentoFormModal from "@/components/contabilidad/DocumentoFormModal";
import DocumentoVisorModal from "@/components/contabilidad/DocumentoVisorModal";
import styles from "@/components/contabilidad/contabilidad.module.css";

const POR_PAGINA = 20;

export default function DocumentosPage() {
  const { t, locale } = useI18n();
  const { session } = useSession();
  const { fmtMoneda } = useRegion();
  const { toast, confirm } = useUi();

  const esSuperadmin = session?.role === "superadmin";

  const [empresaId, setEmpresaId] = useState("");
  const [buscar, setBuscar] = useState("");
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState<TipoDocumento | "">("");
  const [vence, setVence] = useState<"PRONTO" | "VENCIDOS" | "">("");
  const [papelera, setPapelera] = useState(false);
  const [pagina, setPagina] = useState(1);

  const [formAbierto, setFormAbierto] = useState(false);
  const [editando, setEditando] = useState<Documento | null>(null);
  const [viendo, setViendo] = useState<Documento | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);

  /* La búsqueda va al backend: se espera a que deje de escribir. */
  useEffect(() => {
    const espera = setTimeout(() => setQ(buscar.trim()), 300);
    return () => clearTimeout(espera);
  }, [buscar]);

  /* Cualquier cambio de filtro vuelve a la primera página. */
  useEffect(() => { setPagina(1); }, [q, tipo, vence, papelera, empresaId]);

  /* El superadmin no es de ningún negocio: tiene que elegir cuál mira. */
  const { data: empresasOpt } = useData(
    () => FiltroFacturasController.empresas(session),
    [session?.id, session?.role], []
  );
  const empresaNum = esSuperadmin ? Number(empresaId) || undefined : undefined;
  const listo = !!session && (!esSuperadmin || !!empresaNum);

  const { data: lista, loading: cargando, error, reload } = useData(
    () => listo
      ? DocumentosController.listar({
          q, tipo, vence, papelera: papelera ? "1" : "",
          pagina, limite: POR_PAGINA, empresaId: empresaNum,
        })
      : Promise.resolve(PAGINA_VACIA),
    [listo, q, tipo, vence, papelera, pagina, empresaNum],
    PAGINA_VACIA
  );

  const { data: resumen, reload: recargarResumen } = useData(
    () => (listo ? DocumentosController.resumen(empresaNum) : Promise.resolve(null)),
    [listo, empresaNum],
    null
  );

  const recargar = () => { void reload(); void recargarResumen(); };

  /** Una acción sobre un documento, con su aviso y la recarga. */
  const ejecutar = async (d: Documento, accion: () => Promise<unknown>, hecho: string) => {
    if (ocupado) return;
    setOcupado(d.id);
    try {
      await accion();
      toast(hecho, "success");
      recargar();
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    } finally {
      setOcupado(null);
    }
  };

  const descargar = (d: Documento) =>
    DocumentosController.descargar(d).catch((e) =>
      toast(e instanceof Error ? e.message : t("common.error"), "error"));

  const aPapelera = (d: Documento) => confirm({
    title: t("contabilidad.doc.papeleraTitulo"),
    message: t("contabilidad.doc.papeleraMsg", { nombre: d.titulo }),
    confirmLabel: t("contabilidad.doc.aPapelera"),
    onConfirm: () => ejecutar(d, () => DocumentosController.aPapelera(d.id), t("contabilidad.doc.enviadoPapelera")),
  });

  const eliminar = (d: Documento) => confirm({
    title: t("contabilidad.doc.eliminarTitulo"),
    message: t("contabilidad.doc.eliminarMsg", { nombre: d.titulo }),
    confirmLabel: t("contabilidad.doc.eliminarCta"),
    onConfirm: () => ejecutar(d, () => DocumentosController.eliminarDefinitivo(d.id), t("contabilidad.doc.eliminado")),
  });

  const restaurar = (d: Documento) =>
    ejecutar(d, () => DocumentosController.restaurar(d.id), t("contabilidad.doc.restaurado"));

  const totalPaginas = Math.max(1, Math.ceil(lista.total / POR_PAGINA));
  /* Si se vacía la última página (se borró su único documento), se retrocede. */
  useEffect(() => {
    if (!cargando && pagina > totalPaginas) setPagina(totalPaginas);
  }, [cargando, pagina, totalPaginas]);

  const hayFiltros = !!(q || tipo || vence);
  const usado = resumen ? Math.min(100, (resumen.bytesUsados / resumen.bytesCuota) * 100) : 0;
  const diasPronto = resumen?.diasVencePronto ?? 30;

  return (
    <>
      <StatGrid>
        <StatCard
          color="teal" icon={<Icon name="fileText" />}
          label={t("contabilidad.doc.statTotal")} value={resumen ? String(resumen.total) : "—"}
          footer={t("contabilidad.doc.statTotalPie")}
        />
        <StatCard
          color="amber" icon={<Icon name="clock" />}
          label={t("contabilidad.doc.statPronto")} value={resumen ? String(resumen.vencenPronto) : "—"}
          footer={t("contabilidad.doc.statProntoPie", { dias: diasPronto })}
        />
        <StatCard
          color="red" icon={<Icon name="bell" />}
          label={t("contabilidad.doc.statVencidos")} value={resumen ? String(resumen.vencidos) : "—"}
          footer={t("contabilidad.doc.statVencidosPie")}
        />
        <StatCard
          color="navy" icon={<Icon name="box" />}
          label={t("contabilidad.doc.statEspacio")} value={resumen ? fmtTamano(resumen.bytesUsados, locale) : "—"}
          footer={resumen ? t("contabilidad.doc.statEspacioPie", { total: fmtTamano(resumen.bytesCuota, locale) }) : ""}
        />
      </StatGrid>

      <Panel>
        <PanelHead
          title={t(papelera ? "contabilidad.doc.papelera" : "contabilidad.doc.panelTitle")}
          sub={t(papelera ? "contabilidad.doc.papeleraSub" : "contabilidad.doc.panelSub")}
          right={resumen && (
            <div className={styles.espacio}>
              <span className={styles.espacioTexto}>
                {t("contabilidad.doc.espacio", {
                  usado: fmtTamano(resumen.bytesUsados, locale),
                  total: fmtTamano(resumen.bytesCuota, locale),
                })}
              </span>
              <div
                className={styles.espacioBarra}
                role="progressbar"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(usado)}
                aria-label={t("contabilidad.doc.statEspacio")}
              >
                <span
                  className={usado >= 95 ? styles.lleno : usado >= 80 ? styles.casiLleno : undefined}
                  style={{ width: `${usado}%` }}
                />
              </div>
            </div>
          )}
        />

        {esSuperadmin && (
          <Toolbar>
            <FilterGroup>
              <FilterSelect
                value={empresaId}
                onChange={setEmpresaId}
                icon="building"
                label={t("contabilidad.elegirEmpresa")}
                options={[
                  { value: "", label: t("contabilidad.elegirEmpresa") },
                  ...empresasOpt.map((e) => ({ value: e.id, label: e.nombre })),
                ]}
              />
            </FilterGroup>
          </Toolbar>
        )}

        <Toolbar>
          <FilterGroup>
            <SearchBox value={buscar} onChange={setBuscar} placeholder={t("contabilidad.doc.buscar")} compact />
            <FilterSelect
              value={tipo}
              onChange={(v) => setTipo(v as TipoDocumento | "")}
              icon="tag"
              label={t("contabilidad.doc.tipo")}
              options={[
                { value: "", label: t("contabilidad.doc.todosTipos") },
                ...TIPOS_DOCUMENTO.map((x) => ({ value: x, label: t(`contabilidad.tipos.${x}`) })),
              ]}
            />
            <FilterSelect
              value={vence}
              onChange={(v) => setVence(v as "PRONTO" | "VENCIDOS" | "")}
              icon="clock"
              label={t("contabilidad.doc.vence")}
              options={[
                { value: "", label: t("contabilidad.doc.venceTodos") },
                { value: "PRONTO", label: t("contabilidad.doc.vencePronto", { dias: diasPronto }) },
                { value: "VENCIDOS", label: t("contabilidad.doc.venceVencidos") },
              ]}
            />
          </FilterGroup>

          <ToolbarActions>
            <Button variant="ghost" onClick={() => setPapelera((v) => !v)} aria-pressed={papelera}>
              <Icon name={papelera ? "fileText" : "trash"} />
              {papelera
                ? t("contabilidad.doc.verDocumentos")
                : t("contabilidad.doc.verPapelera", { n: resumen?.enPapelera ?? 0 })}
            </Button>
            {!papelera && (
              <Button onClick={() => { setEditando(null); setFormAbierto(true); }} disabled={!listo}>
                <Icon name="plus" /> {t("contabilidad.doc.subir")}
              </Button>
            )}
          </ToolbarActions>
        </Toolbar>

        {papelera && (
          <p className={styles.avisoPapelera}>
            <Icon name="trash" /> {t("contabilidad.doc.papeleraAviso")}
          </p>
        )}

        {!listo ? (
          <EmptyState icon="building" title={t("contabilidad.elegirEmpresa")} message={t("contabilidad.elegirEmpresaMsg")} />
        ) : error ? (
          <EmptyState icon="x" title={t("contabilidad.doc.errCargar")} message={error} />
        ) : cargando && lista.items.length === 0 ? (
          <SkTable cols={7} rows={6} person={-1} />
        ) : lista.items.length === 0 ? (
          <EmptyState
            icon={papelera ? "trash" : "fileText"}
            title={t(papelera ? "contabilidad.doc.papeleraVacia" : hayFiltros ? "contabilidad.doc.sinResultados" : "contabilidad.doc.emptyTitle")}
            message={t(papelera ? "contabilidad.doc.papeleraVaciaMsg" : hayFiltros ? "contabilidad.doc.sinResultadosMsg" : "contabilidad.doc.emptyMsg")}
          />
        ) : (
          <DataTable
            resetKey={`${q}|${tipo}|${vence}|${papelera}|${pagina}`}
            paginacion={{
              pagina,
              totalPaginas,
              total: lista.total,
              desde: (pagina - 1) * POR_PAGINA + 1,
              hasta: Math.min(lista.total, pagina * POR_PAGINA),
              irA: setPagina,
            }}
            headers={[
              t("contabilidad.doc.documento"),
              t("contabilidad.doc.tipo"),
              t("contabilidad.doc.tercero"),
              t("contabilidad.doc.fecha"),
              t("contabilidad.doc.vence"),
              t("contabilidad.doc.importe"),
              t("common.actions"),
            ]}
          >
            {lista.items.map((d) => {
              const estado = estadoVencimiento(d.venceEl, diasPronto);
              return (
                <tr key={d.id}>
                  <td>
                    <div className={styles.docCelda}>
                      <span className={styles.docIcono} aria-hidden>{extensionDe(d.archivoNombre).slice(1)}</span>
                      <span className={styles.docTexto}>
                        <b title={d.titulo}>{d.titulo}</b>
                        <small title={d.archivoNombre}>
                          {d.numero ? `${d.numero} · ` : ""}{d.archivoNombre} · {fmtTamano(d.tamano, locale)}
                        </small>
                        {d.etiquetas.length > 0 && (
                          <span className={styles.etiquetas}>
                            {d.etiquetas.map((e) => <span key={e} className={styles.etiqueta}>{e}</span>)}
                          </span>
                        )}
                      </span>
                    </div>
                  </td>
                  <td><Tag>{t(`contabilidad.tipos.${d.tipo}`)}</Tag></td>
                  <td>{d.tercero || <span className={styles.suave}>—</span>}</td>
                  <td>{d.fechaDocumento ? fmtFechaLarga(d.fechaDocumento) : <span className={styles.suave}>—</span>}</td>
                  <td>
                    {d.venceEl ? (
                      <span className={styles.dosLineas}>
                        {fmtFechaLarga(d.venceEl)}
                        {estado && (
                          <Badge kind={estado === "VENCIDO" ? "cancelado" : "pendiente"}>
                            {t(estado === "VENCIDO" ? "contabilidad.doc.vencido" : "contabilidad.doc.pronto")}
                          </Badge>
                        )}
                      </span>
                    ) : <span className={styles.suave}>—</span>}
                  </td>
                  <td>{d.importe === null ? <span className={styles.suave}>—</span> : <b>{fmtMoneda(d.importe)}</b>}</td>
                  <td>
                    <div className={styles.acciones}>
                      <Button variant="ghost" size="sm" onClick={() => setViendo(d)}>{t("common.view")}</Button>
                      <IconButton
                        onClick={() => void descargar(d)}
                        title={t("common.download")}
                        aria-label={`${t("common.download")}: ${d.titulo}`}
                      >
                        <Icon name="download" />
                      </IconButton>
                      {papelera ? (
                        <>
                          <IconButton
                            onClick={() => void restaurar(d)}
                            disabled={ocupado === d.id}
                            title={t("contabilidad.doc.restaurar")}
                            aria-label={`${t("contabilidad.doc.restaurar")}: ${d.titulo}`}
                          >
                            <Icon name="check" />
                          </IconButton>
                          <IconButton
                            danger
                            onClick={() => eliminar(d)}
                            disabled={ocupado === d.id}
                            title={t("contabilidad.doc.eliminarCta")}
                            aria-label={`${t("contabilidad.doc.eliminarCta")}: ${d.titulo}`}
                          >
                            <Icon name="trash" />
                          </IconButton>
                        </>
                      ) : (
                        <>
                          <IconButton
                            onClick={() => { setEditando(d); setFormAbierto(true); }}
                            title={t("common.edit")}
                            aria-label={`${t("common.edit")}: ${d.titulo}`}
                          >
                            <Icon name="edit" />
                          </IconButton>
                          <IconButton
                            danger
                            onClick={() => aPapelera(d)}
                            disabled={ocupado === d.id}
                            title={t("contabilidad.doc.aPapelera")}
                            aria-label={`${t("contabilidad.doc.aPapelera")}: ${d.titulo}`}
                          >
                            <Icon name="trash" />
                          </IconButton>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </Panel>

      <DocumentoFormModal
        open={formAbierto}
        documento={editando}
        empresaId={empresaNum}
        onClose={() => setFormAbierto(false)}
        onSaved={recargar}
      />

      <DocumentoVisorModal documento={viendo} onClose={() => setViendo(null)} />
    </>
  );
}
