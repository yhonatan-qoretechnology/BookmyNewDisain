"use client";
/* ============================================================
   Asistente Bookmy (control) — «Conversaciones»
   ------------------------------------------------------------
   Lo que hablan los clientes con el asistente en la app y los
   negocios en su panel, más las pruebas antiguas hasta que
   caduquen. Filtros: búsqueda, canal (App, Panel del negocio,
   Pruebas antiguas) y negocio. «Ver» abre la transcripción, con
   las tarjetas tal cual las vio quien escribía (en las del panel,
   con el cliente de cada cita).

   Solo pinta: los datos y los filtros van en useConversaciones.
============================================================ */
import { useMemo, useState } from "react";
import { AsistenteApi } from "@/api/modules";
import type { ApiConversacionAsistenteDetalle } from "@/api/types";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import DataTable from "@/components/ui/DataTable";
import Badge, { Tag } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import { SkTable } from "@/components/ui/Skeleton";
import Toolbar, { SearchBox, FilterGroup, FilterSelect } from "@/components/ui/Toolbar";
import Modal, { ModalTitle, ModalActions } from "@/components/ui/Modal";
import MensajesAsistente from "@/components/asistente/MensajesAsistente";
import TextoConContactos from "@/components/asistente/TextoConContactos";
import { textoDeError } from "@/components/asistente/errores";
import chatStyles from "@/components/asistente/asistente.module.css";
import {
  CANALES,
  etiquetaCanal,
  opcionesDeNegocio,
  partesDelEmail,
  vacioDeLaTabla,
  type CanalConversaciones,
  type VacioTabla,
} from "../conversaciones";
import { AvisoFallo, Sub } from "./Avisos";
import { POR_PAGINA_CONVERSACIONES, type ConversacionesDatos } from "./useConversaciones";
import styles from "../asistente-bookmy.module.css";

/** Un correo que, si no cabe en la línea, se parte delante de la «@»
    (partesDelEmail), no por cualquier letra. */
function Email({ email, className }: { email: string; className?: string }) {
  const [antes, despues] = partesDelEmail(email);
  return (
    <span className={className ? `${styles.email} ${className}` : styles.email}>
      {antes}
      {despues && (
        <>
          <wbr />
          {despues}
        </>
      )}
    </span>
  );
}

/** La tabla de conversaciones sin filas, con el porqué (vacioDeLaTabla):
    la página se quedó vacía («Ir a la primera página»), nada coincide
    con la búsqueda, el canal o el negocio («Limpiar filtros») o aún no
    hay ninguna. El aviso va en una región role="status" que sigue
    montada (vacía) mientras hay filas: así un lector de pantalla lo lee
    cuando aparece. El botón va fuera, para que no se lea como parte del
    aviso. */
function AvisoSinFilas({
  vacio,
  onLimpiar,
  onPrimeraPagina,
}: {
  vacio: VacioTabla | null;
  onLimpiar: () => void;
  onPrimeraPagina: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className={vacio && vacio.tipo !== "vacio" ? styles.sinCoincidencias : undefined}>
      <div role="status">
        {vacio &&
          (vacio.tipo === "vacio" ? (
            <EmptyState icon="chat" title={vacio.titulo} />
          ) : (
            <EmptyState
              icon={vacio.tipo === "filtro" ? "search" : "list"}
              title={vacio.titulo}
              message={vacio.texto}
              style={{ paddingBottom: 16 }}
            />
          ))}
      </div>
      {vacio?.tipo === "filtro" && (
        <Button size="sm" variant="ghost" className={styles.botonSuave} onClick={onLimpiar}>
          <Icon name="close" /> {t("asistente.limpiarFiltros")}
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

export default function Conversaciones({ conv, diasRetencion }: { conv: ConversacionesDatos; diasRetencion: number }) {
  const { t, locale } = useI18n();
  const { toast } = useUi();
  const numero = useMemo(() => new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES"), [locale]);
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

  /* Los negocios del desplegable, por nombre, con el elegido siempre dentro */
  const negocios = useMemo(() => opcionesDeNegocio(conv.empresas, conv.empresa, locale), [conv.empresas, conv.empresa, locale]);

  const [detalle, setDetalle] = useState<ApiConversacionAsistenteDetalle | null>(null);
  const abrir = async (id: string) => {
    try {
      setDetalle(await AsistenteApi.conversacionDetalle(id));
    } catch (e) {
      toast(textoDeError(e, t), "error");
    }
  };

  const { data, loading, error } = conv;
  const totalPaginas = data ? Math.max(1, Math.ceil(data.total / POR_PAGINA_CONVERSACIONES)) : 1;
  const sinFilas = data && data.items.length === 0 ? vacioDeLaTabla(data, t) : null;
  const subDetalle =
    detalle && (detalle.canal !== "APP" || detalle.empresa)
      ? [etiquetaCanal(detalle.canal, t), detalle.empresa?.nombre].filter(Boolean).join(" · ")
      : null;

  return (
    <>
      <Panel className={`${styles.seccion} ${styles.tabla}`}>
        <PanelHead
          title={
            /* Donde va el foco tras los botones del aviso sin filas y tras
               «Conversaciones» en «Uso por negocio». Con teclado lleva el
               anillo de siempre ([tabindex]:focus-visible, globals.css);
               con ratón o dedo, no. */
            <span ref={conv.titulo} tabIndex={-1} className={styles.ancla}>
              {t("asistente.convTitulo")}
            </span>
          }
          sub={<Sub>{cuenta(diasRetencion, "asistente.convSub")}</Sub>}
        />
        <Toolbar>
          <FilterGroup>
            <SearchBox compact value={conv.qEscrita} onChange={conv.setQEscrita} placeholder={t("asistente.buscar")} />
            <FilterSelect
              value={conv.canal}
              onChange={(v) => conv.setCanal(v as CanalConversaciones)}
              icon="chat"
              label={t("asistente.canal")}
              options={[
                { value: "", label: t("asistente.canalTodos") },
                ...CANALES.map((c) => ({ value: c, label: etiquetaCanal(c, t) })),
              ]}
            />
            <FilterSelect
              value={conv.empresa ? String(conv.empresa.id) : ""}
              onChange={(v) => conv.setEmpresa(negocios.find((e) => String(e.id) === v) ?? null)}
              icon="building"
              label={t("asistente.negocio")}
              options={[
                { value: "", label: t("asistente.negocioTodos") },
                ...negocios.map((e) => ({ value: String(e.id), label: e.nombre })),
              ]}
            />
          </FilterGroup>
        </Toolbar>

        {error && <AvisoFallo texto={t("asistente.falloConversaciones")} onReintentar={() => void conv.reload()} />}
        {loading && !data && <SkTable cols={6} rows={5} person={-1} />}
        {data && <AvisoSinFilas vacio={sinFilas} onLimpiar={conv.limpiarFiltros} onPrimeraPagina={conv.irPrimeraPagina} />}
        {data && data.items.length > 0 && (
          <DataTable
            headers={[
              t("asistente.colUsuario"),
              t("asistente.colNegocio"),
              t("asistente.colUltimo"),
              t("asistente.colTurnos"),
              t("asistente.colReservas"),
              t("asistente.colFecha"),
              "",
            ]}
            resetKey={`${conv.pagina}-${data.filtro.canal}-${data.filtro.empresa?.id ?? ""}-${data.filtro.q}`}
            paginacion={{
              pagina: conv.pagina,
              totalPaginas,
              total: data.total,
              desde: (conv.pagina - 1) * POR_PAGINA_CONVERSACIONES + 1,
              hasta: Math.min(conv.pagina * POR_PAGINA_CONVERSACIONES, data.total),
              irA: conv.setPagina,
            }}
          >
            {data.items.map((c) => (
              <tr key={c.id}>
                <td>
                  <div className={styles.usuario}>
                    <b>{c.usuario.nombre || <Email email={c.usuario.email} />}</b>
                    {c.usuario.nombre && <Email email={c.usuario.email} className={styles.mudo} />}
                    {c.canal === "NEGOCIO" && <Tag>{t("asistente.canalNegocio")}</Tag>}
                    {c.canal === "PRUEBA" && <Badge kind="pendiente">{t("asistente.etiquetaPrueba")}</Badge>}
                  </div>
                </td>
                <td className={styles.celdaNombre}>{c.empresa ? c.empresa.nombre : <span className={styles.mudo}>—</span>}</td>
                <td className={styles.ultimo}>
                  {c.ultimo?.error ? (
                    <Badge kind="cancelado" style={{ whiteSpace: "normal" }}>{t("asistente.errorModelo")}</Badge>
                  ) : c.ultimo?.texto != null ? (
                    /* En una línea con su «…» (en móvil, entero); cada contacto enmascarado, sin partir */
                    <span className={styles.ultimoTexto}>
                      <TextoConContactos texto={c.ultimo.texto} />
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td>{c.turnos}</td>
                <td>{c.reservas > 0 ? <Badge kind="confirmada">{c.reservas}</Badge> : "0"}</td>
                <td>{fecha(c.updatedAt)}</td>
                <td>
                  <Button size="sm" variant="ghost" className={styles.botonSuave} onClick={() => void abrir(c.id)}>
                    {t("asistente.ver")}
                  </Button>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Panel>

      {/* El modal se pinta en <body> (portal), fuera de .pagina: .modal
          vuelve a poner los colores de la página. */}
      <Modal open={!!detalle} onClose={() => setDetalle(null)} maxWidth={640} contentScroll>
        {detalle && (
          <div className={styles.modal}>
            <ModalTitle>{t("asistente.transcripcion", { u: detalle.usuario.nombre || detalle.usuario.email })}</ModalTitle>
            {subDetalle && <p className={styles.modalSub}>{subDetalle}</p>}
            {/* Las tarjetas como las vio quien escribía: las del panel, en
                modo negocio (la agenda con cliente y profesional). Sin
                onAccion, ningún botón manda nada. */}
            <div className={chatStyles.transcripcion}>
              <MensajesAsistente mensajes={detalle.mensajes} detalle modo={detalle.canal === "NEGOCIO" ? "negocio" : "app"} />
            </div>
            <ModalActions>
              <Button variant="ghost" className={styles.botonSuave} onClick={() => setDetalle(null)}>
                {t("asistente.cerrar")}
              </Button>
            </ModalActions>
          </div>
        )}
      </Modal>
    </>
  );
}
