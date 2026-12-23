"use client";
/* ============================================================
   Asistente Bookmy (control) — «Uso por negocio»
   ------------------------------------------------------------
   El asistente del panel en cada negocio: plan, mensajes, lo que
   hizo (reservas, cancelaciones, cambios y altas), las reservas
   que le trajo el asistente de la app, el gasto estimado y el
   último uso. Con un interruptor por negocio para apagárselo a
   uno solo. Un negocio sin Pro conserva su interruptor, con una
   nota: no puede usarlo hasta tener Pro o Platino.

   Solo pinta: los datos y el interruptor van en useUsoPorNegocio.
   Las filas van escritas aquí como <tr>, no en un componente: la
   tabla (DataTable) solo anima y etiqueta sus <tr> directos.
============================================================ */
import { useMemo, useRef } from "react";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import DataTable from "@/components/ui/DataTable";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import Switch from "@/components/ui/Switch";
import { SkTable } from "@/components/ui/Skeleton";
import Toolbar, { SearchBox, FilterGroup, FilterSelect } from "@/components/ui/Toolbar";
import type { EmpresaFiltro } from "../conversaciones";
import { AvisoFallo, Sub } from "./Avisos";
import {
  PERIODOS,
  POR_PAGINA_NEGOCIOS,
  accionesDelPanel,
  activoDe,
  clavePlan,
  errorDe,
  esPeriodo,
  guardandoDe,
  vacioDeNegocios,
  type VacioNegocios,
} from "./negocios";
import { formatoUsd, textoGasto } from "./uso";
import type { UsoPorNegocioDatos } from "./useUsoPorNegocio";
import styles from "../asistente-bookmy.module.css";

/** La tabla sin filas, con el porqué (vacioDeNegocios). Como en
    Conversaciones: el aviso va en una región role="status" que sigue
    montada (vacía) mientras hay filas, y el botón va fuera. */
function AvisoSinNegocios({
  vacio,
  onLimpiar,
  onPrimeraPagina,
}: {
  vacio: VacioNegocios | null;
  onLimpiar: () => void;
  onPrimeraPagina: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className={vacio && vacio.tipo !== "vacio" ? styles.sinCoincidencias : undefined}>
      <div role="status">
        {vacio &&
          (vacio.tipo === "vacio" ? (
            <EmptyState icon="building" title={vacio.titulo} />
          ) : (
            <EmptyState
              icon={vacio.tipo === "busqueda" ? "search" : "list"}
              title={vacio.titulo}
              message={vacio.texto}
              style={{ paddingBottom: 16 }}
            />
          ))}
      </div>
      {vacio?.tipo === "busqueda" && (
        <Button size="sm" variant="ghost" className={styles.botonSuave} onClick={onLimpiar}>
          <Icon name="close" /> {t("asistente.limpiarBusqueda")}
        </Button>
      )}
      {vacio?.tipo === "pasada" && (
        <Button size="sm" variant="ghost" className={styles.botonSuave} onClick={onPrimeraPagina}>
          <Icon name="chevron-left" /> {t("asistente.irPrimeraPagina")}
        </Button>
      )}
    </div>
  );
}

export default function UsoPorNegocio({
  uso,
  onVerConversaciones,
}: {
  uso: UsoPorNegocioDatos;
  /** «Conversaciones» en una fila: las de ese negocio, más abajo */
  onVerConversaciones: (e: EmpresaFiltro) => void;
}) {
  const { t, locale } = useI18n();
  const numero = useMemo(() => new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES"), [locale]);
  const usd = useMemo(() => formatoUsd(locale), [locale]);
  const fechas = useMemo(
    () => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", { dateStyle: "medium", timeStyle: "short" }),
    [locale]
  );
  const fecha = (iso: string) => {
    try {
      return fechas.format(new Date(iso));
    } catch {
      return iso;
    }
  };
  /** Singular y plural: la clave `${clave}Uno` es la forma de 1. */
  const cuenta = (n: number, clave: string) => t(n === 1 ? `${clave}Uno` : clave, { n: numero.format(n) });

  /* Tras los botones del aviso sin filas, el foco pasa al título (como
     en Conversaciones), sin mover la página. */
  const titulo = useRef<HTMLSpanElement>(null);
  const alTitulo = () => titulo.current?.focus({ preventScroll: true });

  const { data, loading, error } = uso;
  const marca = data?.marca ?? 0;
  const totalPaginas = data ? Math.max(1, Math.ceil(data.total / POR_PAGINA_NEGOCIOS)) : 1;
  const vacio = data && data.filas.length === 0 ? vacioDeNegocios({ q: data.filtro.q, total: data.total }, t) : null;

  return (
    <Panel className={`${styles.seccion} ${styles.tabla}`}>
      <PanelHead
        title={
          <span ref={titulo} tabIndex={-1}>
            {t("asistente.negTitulo")}
          </span>
        }
        sub={<Sub>{t("asistente.negSub")}</Sub>}
      />
      <Toolbar>
        <FilterGroup>
          <SearchBox compact value={uso.qEscrita} onChange={uso.setQEscrita} placeholder={t("asistente.negBuscar")} />
          <FilterSelect
            value={String(uso.dias)}
            onChange={(v) => {
              const n = Number(v);
              if (esPeriodo(n)) uso.setDias(n);
            }}
            icon="calendar"
            label={t("asistente.negPeriodo")}
            options={PERIODOS.map((d) => ({ value: String(d), label: cuenta(d, "asistente.periodo") }))}
          />
        </FilterGroup>
      </Toolbar>

      {error && <AvisoFallo texto={t("asistente.falloNegocios")} onReintentar={() => void uso.reload()} />}
      {loading && !data && <SkTable cols={6} rows={5} person={-1} />}
      {data && (
        <AvisoSinNegocios
          vacio={vacio}
          onLimpiar={() => {
            uso.limpiarBusqueda();
            alTitulo();
          }}
          onPrimeraPagina={() => {
            uso.irPrimeraPagina();
            alTitulo();
          }}
        />
      )}
      {data && data.filas.length > 0 && (
        <DataTable
          headers={[
            t("asistente.negColNegocio"),
            t("asistente.negColMensajes"),
            t("asistente.negColPanel"),
            t("asistente.negColDesdeApp"),
            t("asistente.negColGasto"),
            t("asistente.negColUltimo"),
            t("asistente.negColAsistente"),
            "",
          ]}
          resetKey={`${uso.pagina}-${data.filtro.dias}-${data.filtro.q}`}
          paginacion={{
            pagina: uso.pagina,
            totalPaginas,
            total: data.total,
            desde: (uso.pagina - 1) * POR_PAGINA_NEGOCIOS + 1,
            hasta: Math.min(uso.pagina * POR_PAGINA_NEGOCIOS, data.total),
            irA: uso.setPagina,
          }}
        >
          {data.filas.map((f) => {
            const activo = activoDe(f, uso.cambios, marca);
            const guardando = guardandoDe(f, uso.cambios);
            const fallo = errorDe(f, uso.cambios, marca);
            const acciones = accionesDelPanel(f);
            const gasto = textoGasto(f.costeEstimadoUsd, usd, t);
            return (
              <tr key={f.empresaId}>
                <td>
                  <div className={styles.celdaNegocio}>
                    <b>{f.nombre}</b>
                    <span className={`${styles.plan} ${f.conPlan ? styles.planCon : ""}`}>
                      <Icon name="crown" aria-hidden />
                      {t(clavePlan(f.plan))}
                    </span>
                  </div>
                </td>
                <td>
                  <div className={styles.celdaCifra}>
                    <b>{numero.format(f.mensajes)}</b>
                    {/* Una cuenta debajo de otra, cada una entera */}
                    <span className={`${styles.mudo} ${styles.junto}`}>{cuenta(f.conversaciones, "asistente.nConversaciones")}</span>
                    <span className={`${styles.mudo} ${styles.junto}`}>{cuenta(f.usuarios, "asistente.nUsuarios")}</span>
                  </div>
                </td>
                <td>
                  {acciones.length > 0 ? (
                    <ul className={styles.chips}>
                      {acciones.map((a) => (
                        <li key={a.campo}>{cuenta(a.n, a.clave)}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className={styles.mudo}>—</span>
                  )}
                </td>
                <td>{numero.format(f.reservasDesdeApp)}</td>
                <td>
                  <div className={styles.celdaCifra}>
                    <b>{gasto ?? t("asistente.sinEstimacion")}</b>
                    <span className={styles.mudo}>{cuenta(f.tokensEntrada + f.tokensSalida, "asistente.nTokens")}</span>
                  </div>
                </td>
                <td>{f.ultimoUso ? fecha(f.ultimoUso) : <span className={styles.mudo}>{t("asistente.nunca")}</span>}</td>
                <td>
                  <div className={styles.celdaInterruptor}>
                    <span className={styles.interruptorFila}>
                      {/* La etiqueta da al interruptor (44×24) un área de toque
                          de 44×44. Mientras guarda, otro toque no hace nada. */}
                      <label className={styles.zonaSwitch} aria-busy={guardando || undefined}>
                        <Switch
                          checked={activo}
                          onChange={(v) => void uso.cambiarActivo(f, v)}
                          label={t(f.conPlan ? "asistente.interruptorNegocio" : "asistente.interruptorNegocioSinPro", { n: f.nombre })}
                        />
                      </label>
                      <span className={styles.estadoSwitch} aria-hidden>
                        {activo ? t("asistente.encendido") : t("asistente.apagadoCorto")}
                      </span>
                    </span>
                    {!f.conPlan && <span className={styles.pista}>{t("asistente.sinPro")}</span>}
                    {fallo && <span className={styles.errorFila}>{t("asistente.negNoGuardado", { e: fallo })}</span>}
                  </div>
                </td>
                <td>
                  {/* Entre 721 y 1200 px, solo el icono (asistente-bookmy.module.css):
                      el nombre lo dan aria-label y, al pasar el ratón, title */}
                  {f.ultimoUso && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className={`${styles.botonSuave} ${styles.botonConversaciones}`}
                      onClick={() => onVerConversaciones({ id: f.empresaId, nombre: f.nombre })}
                      aria-label={t("asistente.verConversacionesDe", { n: f.nombre })}
                      title={t("asistente.verConversacionesDe", { n: f.nombre })}
                    >
                      <Icon name="chat" />
                      <span className={styles.textoBoton}>{t("asistente.verConversaciones")}</span>
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </DataTable>
      )}
    </Panel>
  );
}
