"use client";
/* ============================================================
   PlantillasMensaje — Campañas → Plantillas
   ------------------------------------------------------------
   Los mensajes que el negocio guarda para reutilizar en sus
   campañas: nombre, canal (correo o WhatsApp), asunto, texto con
   formato y hasta 2 imágenes de 100 KB como máximo (el límite se
   dice antes de elegir la imagen).
   «Usar en campaña» abre el asistente con la plantilla cargada.
============================================================ */
import { useRef, useState } from "react";
import type { ApiCanalCampana, ApiPlantillaMensaje } from "@/api/types";
import { MarketingApi } from "@/api/modules";
import { useData } from "@/hooks/useData";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import DataTable from "@/components/ui/DataTable";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import MenuAcciones from "@/components/ui/MenuAcciones";
import { SkTable } from "@/components/ui/Skeleton";
import { Field } from "@/components/ui/Modal";
import EditorMensaje, { type EditorMensajeHandle } from "./EditorMensaje";
import ImagenesAdjuntas, { MAX_IMAGENES, desdeDataUrls, type ImagenAdjunta, type ImagenesAdjuntasHandle } from "./ImagenesAdjuntas";
import VistaPreviaMensaje from "./VistaPreviaMensaje";
import { aPlano } from "./formatoMensaje";
import styles from "./marketing.module.css";

const VARIABLES = ["nombre", "negocio", "enlace_reserva"] as const;
const MAX_MENSAJE = 2000;

function fmtFecha(iso: string, locale: string) {
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", { dateStyle: "medium" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Lo que abre el editor: una plantilla existente, una copia o una nueva. */
type Edicion = { plantilla: ApiPlantillaMensaje | null; copia?: boolean };

export default function PlantillasMensaje({
  empresaId,
  onUsar,
}: {
  empresaId?: number;
  /** Abre Campañas con esta plantilla cargada */
  onUsar: (plantillaId: number) => void;
}) {
  const { t, locale } = useI18n();
  const { toast, confirm } = useUi();
  const { data: plantillas, loading, reload } = useData(
    () => MarketingApi.plantillas(empresaId),
    [empresaId],
    [] as ApiPlantillaMensaje[]
  );
  const [edicion, setEdicion] = useState<Edicion | null>(null);

  const borrar = (p: ApiPlantillaMensaje) =>
    confirm({
      title: t("plantillas.borrarTitulo"),
      message: t("plantillas.borrarTexto", { nombre: p.nombre }),
      onConfirm: async () => {
        try {
          await MarketingApi.borrarPlantilla(p.id, empresaId);
          toast(t("plantillas.borrada"), "success");
          await reload();
        } catch (e) {
          toast(e instanceof Error ? e.message : t("common.error"), "error");
        }
      },
    });

  if (edicion) {
    return (
      <EditorPlantilla
        key={edicion.plantilla?.id ?? "nueva"}
        empresaId={empresaId}
        edicion={edicion}
        onCancelar={() => setEdicion(null)}
        onGuardada={async () => { setEdicion(null); await reload(); }}
      />
    );
  }

  return (
    <Panel>
      <PanelHead
        title={t("plantillas.titulo")}
        sub={t("plantillas.sub")}
        right={<Button size="sm" onClick={() => setEdicion({ plantilla: null })}><Icon name="plus" /> {t("plantillas.nueva")}</Button>}
      />
      {loading && plantillas.length === 0 ? (
        <SkTable cols={5} rows={4} person={-1} />
      ) : plantillas.length === 0 ? (
        <EmptyState icon="fileText" title={t("plantillas.vacio")} message={t("plantillas.vacioMsg")} />
      ) : (
        <DataTable
          headers={[
            t("marketing.colNombre"),
            t("marketing.canal"),
            t("marketing.imagenes"),
            t("plantillas.colActualizada"),
            t("common.actions"),
          ]}
        >
          {plantillas.map((p) => (
            <tr key={p.id}>
              <td>
                <div className={styles.nombreCampana}>
                  <span className={`${styles.canalIcono} ${p.canal === "WHATSAPP" ? styles.canalWa : styles.canalMail}`}>
                    <Icon name={p.canal === "WHATSAPP" ? "message" : "mail"} />
                  </span>
                  <span className={styles.nombreTexto}>
                    <b>{p.nombre}</b>
                    <span>{p.asunto ? `${p.asunto} — ` : ""}{aPlano(p.mensaje)}</span>
                  </span>
                </div>
              </td>
              <td>{p.canal === "WHATSAPP" ? "WhatsApp" : t("common.email")}</td>
              <td>
                {p.imagenes?.length ? (
                  <span className={styles.miniaturas}>
                    {p.imagenes.map((url, i) => (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img key={i} src={url} alt="" />
                    ))}
                  </span>
                ) : "—"}
              </td>
              <td>{fmtFecha(p.updatedAt, locale)}</td>
              <td>
                <MenuAcciones
                  etiqueta={t("marketing.accionesDe", { nombre: p.nombre })}
                  acciones={[
                    { etiqueta: t("plantillas.usarEnCampana"), icono: "send", onClick: () => onUsar(p.id) },
                    { etiqueta: t("common.edit"), icono: "edit", onClick: () => setEdicion({ plantilla: p }) },
                    { etiqueta: t("plantillas.duplicar"), icono: "plus", onClick: () => setEdicion({ plantilla: p, copia: true }) },
                    { etiqueta: t("common.delete"), icono: "trash", peligro: true, onClick: () => borrar(p) },
                  ]}
                />
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </Panel>
  );
}

/* ── Editor ───────────────────────────────────────────────── */
function EditorPlantilla({
  empresaId,
  edicion,
  onCancelar,
  onGuardada,
}: {
  empresaId?: number;
  edicion: Edicion;
  onCancelar: () => void;
  onGuardada: () => Promise<void> | void;
}) {
  const { t } = useI18n();
  const { toast } = useUi();
  const { session } = useSession();
  const base = edicion.plantilla;
  const editando = !!base && !edicion.copia;

  const [nombre, setNombre] = useState(base ? (edicion.copia ? t("plantillas.copiaDe", { nombre: base.nombre }) : base.nombre) : "");
  const [canal, setCanal] = useState<ApiCanalCampana>(base?.canal ?? "EMAIL");
  const [asunto, setAsunto] = useState(base?.asunto ?? "");
  const [mensaje, setMensaje] = useState(base?.mensaje ?? "");
  const [imagenes, setImagenes] = useState<ImagenAdjunta[]>(() => desdeDataUrls(base?.imagenes, base?.nombre ?? ""));
  const [guardando, setGuardando] = useState(false);
  const editorRef = useRef<EditorMensajeHandle>(null);
  const imagenesRef = useRef<ImagenesAdjuntasHandle>(null);
  const negocio = session?.negocioName || "Bookmy";

  const insertarVariable = (v: string) => {
    const marca = `{{${v}}}`;
    if (editorRef.current) editorRef.current.insertar(marca);
    else setMensaje((m) => m + marca);
  };

  const guardar = async () => {
    if (nombre.trim().length < 2) { toast(t("plantillas.faltaNombre"), "error"); return; }
    if (canal === "EMAIL" && !asunto.trim()) { toast(t("marketing.faltaAsunto"), "error"); return; }
    if (mensaje.trim().length < 5) { toast(t("marketing.faltaMensaje"), "error"); return; }
    if (mensaje.length > MAX_MENSAJE) { toast(t("marketing.mensajeLargo", { max: MAX_MENSAJE }), "error"); return; }
    setGuardando(true);
    const dto = {
      ...(empresaId && { empresaId }),
      nombre: nombre.trim(),
      canal,
      ...(canal === "EMAIL" && { asunto: asunto.trim() }),
      mensaje: mensaje.trim(),
      imagenes: imagenes.map((i) => i.url),
    };
    try {
      if (editando) await MarketingApi.editarPlantilla(base!.id, dto);
      else await MarketingApi.crearPlantilla(dto);
      toast(t("plantillas.guardada"), "success");
      await onGuardada();
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Panel>
      <PanelHead
        title={editando ? t("plantillas.editar") : t("plantillas.nueva")}
        sub={t("plantillas.editorSub")}
      />

      <Field label={t("plantillas.nombre")} htmlFor="pl-nombre">
        <input id="pl-nombre" className={styles.input} value={nombre} maxLength={120}
          placeholder={t("plantillas.nombrePh")} onChange={(e) => setNombre(e.target.value)} />
      </Field>

      <h3 className={styles.bloqueTitulo}>{t("marketing.canalTitulo")}</h3>
      <div className={styles.canales}>
        <button
          type="button"
          className={`${styles.canal} ${canal === "WHATSAPP" ? styles.canalOn : ""}`}
          onClick={() => setCanal("WHATSAPP")}
          aria-pressed={canal === "WHATSAPP"}
        >
          <span className={`${styles.canalIcono} ${styles.canalWa}`}><Icon name="message" /></span>
          <span className={styles.canalTexto}>
            <b>WhatsApp</b>
            <span>{t("marketing.waSub")}</span>
          </span>
          <span className={styles.radio} />
        </button>
        <button
          type="button"
          className={`${styles.canal} ${canal === "EMAIL" ? styles.canalOn : ""}`}
          onClick={() => setCanal("EMAIL")}
          aria-pressed={canal === "EMAIL"}
        >
          <span className={`${styles.canalIcono} ${styles.canalMail}`}><Icon name="mail" /></span>
          <span className={styles.canalTexto}>
            <b>{t("common.email")}</b>
            <span>{t("marketing.mailSub")}</span>
          </span>
          <span className={styles.radio} />
        </button>
      </div>

      <div className={styles.mensajeGrid}>
        <div>
          {canal === "EMAIL" && (
            <Field label={t("marketing.asunto")} htmlFor="pl-asunto">
              <input id="pl-asunto" className={styles.input} value={asunto} maxLength={200} onChange={(e) => setAsunto(e.target.value)} />
            </Field>
          )}
          <Field label={canal === "WHATSAPP" ? t("marketing.mensajeWa") : t("marketing.mensajeMail")} htmlFor="pl-mensaje">
            <EditorMensaje
              id="pl-mensaje"
              ref={editorRef}
              valor={mensaje}
              onCambio={setMensaje}
              placeholder={t("marketing.mensajePh")}
              conTitulos={canal === "EMAIL"}
              onImagen={() => imagenesRef.current?.abrir()}
              imagenDeshabilitada={imagenes.length >= MAX_IMAGENES}
            />
          </Field>
          <div className={styles.variables}>
            {t("marketing.variables")}:
            {VARIABLES.map((v) => (
              <button key={v} type="button" className={styles.variable} onClick={() => insertarVariable(v)}>{`{{${v}}}`}</button>
            ))}
            <span className={`${styles.contador} ${mensaje.length > MAX_MENSAJE ? styles.contadorMal : ""}`}>{mensaje.length} / {MAX_MENSAJE}</span>
          </div>

          <ImagenesAdjuntas ref={imagenesRef} imagenes={imagenes} onChange={setImagenes} />
        </div>

        <div>
          <span className={styles.seccionTitulo}>{t("marketing.vistaPrevia")}</span>
          <VistaPreviaMensaje canal={canal} negocio={negocio} asunto={asunto} mensaje={mensaje} imagenes={imagenes} />
        </div>
      </div>

      <div className={styles.pie}>
        <Button variant="ghost" onClick={onCancelar} disabled={guardando}>← {t("common.cancel")}</Button>
        <span className={styles.espacio} />
        <Button onClick={() => void guardar()} disabled={guardando}>
          <Icon name="check" /> {guardando ? t("plantillas.guardando") : t("plantillas.guardar")}
        </Button>
      </div>
    </Panel>
  );
}
