"use client";
/* ============================================================
   Asistente Bookmy — el chatbot de la app (solo SUPER_ADMIN)
   ------------------------------------------------------------
   Cualquier usuario de la app lo enciende o apaga desde sus
   ajustes; aquí se gobierna para toda la plataforma:
     · interruptor general, saludo, botones de arranque,
       indicaciones, topes, retención y modelo;
     · uso de los últimos 7 días (conversaciones, reservas,
       mensajes del día frente al tope, tokens);
     · un chat para probarlo en MODO PRUEBA (no reserva de verdad),
       que funciona aunque el interruptor general esté apagado;
     · las conversaciones de los usuarios, para ajustarlo.

   El formulario solo se guarda si todo vale (formulario.ts): un
   número vacío ya no se convierte en 1. El interruptor guarda al
   momento y no toca lo que haya escrito sin guardar.
============================================================ */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/constants";
import { AsistenteApi } from "@/api/modules";
import type { ApiConfigAsistente, ApiConversacionAsistenteDetalle } from "@/api/types";
import { useData } from "@/hooks/useData";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import StatCard, { StatGrid } from "@/components/ui/StatCard";
import DataTable from "@/components/ui/DataTable";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import Switch from "@/components/ui/Switch";
import { SkTable } from "@/components/ui/Skeleton";
import Toolbar, { SearchBox, FilterGroup, FilterSelect } from "@/components/ui/Toolbar";
import Modal, { ModalTitle, ModalActions } from "@/components/ui/Modal";
import ChatPrueba, { type SituacionChat } from "@/components/asistente/ChatPrueba";
import MensajesAsistente from "@/components/asistente/MensajesAsistente";
import { falloDeCarga, textoDeError } from "@/components/asistente/errores";
import chatStyles from "@/components/asistente/asistente.module.css";
import Esqueleto from "./Esqueleto";
import { LIMITES, aConfigDto, aFormulario, mismoFormulario, validarFormulario, type FormularioAsistente } from "./formulario";
import styles from "./asistente-bookmy.module.css";

const POR_PAGINA = 15;

/** Lo escrito en el formulario y la configuración de la que salió.
    Si no coinciden, hay cambios sin guardar y una recarga no los pisa. */
interface Edicion {
  form: FormularioAsistente;
  base: FormularioAsistente;
}
const edicionDe = (c: ApiConfigAsistente): Edicion => {
  const f = aFormulario(c);
  return { form: f, base: f };
};

/** ids de ayuda y error para aria-describedby (los vacíos no cuentan) */
const describe = (...ids: (string | false | undefined)[]) => ids.filter(Boolean).join(" ") || undefined;

/** Una parte de la página no cargó: se dice en su sitio y se puede reintentar. */
function AvisoFallo({ texto, onReintentar }: { texto: string; onReintentar: () => void }) {
  const { t } = useI18n();
  return (
    <div className={styles.avisoFallo} role="alert">
      <span>
        <Icon name="circle-x" aria-hidden />
        {texto}
      </span>
      <Button size="sm" variant="ghost" onClick={onReintentar}>
        <Icon name="refresh" /> {t("asistente.reintentar")}
      </Button>
    </div>
  );
}

export default function AsistenteBookmyPage() {
  const router = useRouter();
  const { session } = useSession();
  const { t, locale } = useI18n();
  const { toast } = useUi();
  const esSuper = session?.role === "superadmin";

  useEffect(() => {
    if (session && !esSuper) router.replace(ROUTES.dashboard);
  }, [session, esSuper, router]);

  /* ── Configuración ───────────────────────────────────────────
     Va aparte de useData porque hace falta el error entero (404 si el
     backend aún no tiene el asistente, 500 si falta la migración, o sin
     red) y decidir si la recarga puede rehacer el formulario. */
  const [config, setConfig] = useState<ApiConfigAsistente | null>(null);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [falloConfig, setFalloConfig] = useState<unknown>(null);
  const [cargandoConfig, setCargandoConfig] = useState(false);

  /** Devuelve el error, si lo hubo. */
  const cargarConfig = useCallback(async (): Promise<unknown> => {
    setCargandoConfig(true);
    try {
      const c = await AsistenteApi.config();
      setConfig(c);
      setFalloConfig(null);
      /* Lo que se haya escrito sin guardar no se toca */
      setEdicion((e) => (e && !mismoFormulario(e.form, e.base) ? e : edicionDe(c)));
      return null;
    } catch (e) {
      setFalloConfig(e);
      return e;
    } finally {
      setCargandoConfig(false);
    }
  }, []);

  useEffect(() => {
    if (esSuper) void cargarConfig();
  }, [esSuper, cargarConfig]);

  const { data: resumen, error: errorResumen, reload: recargarResumen } = useData(
    () => (esSuper ? AsistenteApi.resumen(7) : Promise.resolve(null)),
    [esSuper],
    null
  );
  const { data: estado, reload: recargarEstado } = useData(
    () => (esSuper ? AsistenteApi.estado() : Promise.resolve(null)),
    [esSuper],
    null
  );

  /* Conversaciones: búsqueda con un respiro para no pedir en cada tecla */
  const [qEscrita, setQEscrita] = useState("");
  const [q, setQ] = useState("");
  const [canal, setCanal] = useState<"" | "APP" | "PRUEBA">("");
  const [pagina, setPagina] = useState(1);
  useEffect(() => {
    const id = setTimeout(() => {
      setQ(qEscrita.trim());
      setPagina(1);
    }, 350);
    return () => clearTimeout(id);
  }, [qEscrita]);
  const {
    data: conversaciones,
    loading: cargandoConvs,
    error: errorConvs,
    reload: recargarConversaciones,
  } = useData(
    () => (esSuper ? AsistenteApi.conversaciones({ pagina, limite: POR_PAGINA, canal, q }) : Promise.resolve(null)),
    [esSuper, pagina, canal, q],
    null
  );
  const [detalle, setDetalle] = useState<ApiConversacionAsistenteDetalle | null>(null);

  const numero = useMemo(() => new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES"), [locale]);
  const fecha = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
    } catch {
      return iso;
    }
  };
  /** Singular y plural: la clave `${clave}Uno` es la forma de 1. */
  const cuenta = (n: number, clave: string) => t(n === 1 ? `${clave}Uno` : clave, { n: numero.format(n) });

  /* ── Recargar ─────────────────────────────────────────────── */
  const [actualizando, setActualizando] = useState(false);
  const actualizar = async () => {
    setActualizando(true);
    const [fallo] = await Promise.all([cargarConfig(), recargarResumen(), recargarEstado(), recargarConversaciones()]);
    setActualizando(false);
    if (fallo) toast(textoDeError(fallo, t), "error");
  };
  const reintentar = () => {
    void Promise.all([cargarConfig(), recargarResumen(), recargarEstado(), recargarConversaciones()]);
  };

  /* ── Guardar ──────────────────────────────────────────────── */
  const [guardandoForm, setGuardandoForm] = useState(false);
  const [guardandoActivo, setGuardandoActivo] = useState(false);

  /* El interruptor guarda al momento y SOLO cambia `activo`: lo escrito
     en el formulario sin guardar se queda como está. Se mueve en el acto
     y vuelve atrás si el servidor no lo acepta. */
  const cambiarActivo = async (activo: boolean) => {
    if (!config || guardandoActivo) return;
    setGuardandoActivo(true);
    setConfig((c) => (c ? { ...c, activo } : c));
    try {
      const r = await AsistenteApi.guardarConfig({ activo });
      setConfig((c) => (c ? { ...c, activo: r.activo, updatedAt: r.updatedAt } : r));
      toast(t(r.activo ? "asistente.encendidoAviso" : "asistente.apagadoAviso"), "success");
      void recargarEstado();
    } catch (e) {
      setConfig((c) => (c ? { ...c, activo: !activo } : c));
      toast(textoDeError(e, t), "error");
    } finally {
      setGuardandoActivo(false);
    }
  };

  const form = edicion?.form ?? null;
  const errores = useMemo(() => (form ? validarFormulario(form) : {}), [form]);
  const hayErrores = Object.keys(errores).length > 0;

  const guardarFormulario = async () => {
    if (!edicion || guardandoForm) return;
    const enviado = edicion.form;
    const dto = aConfigDto(enviado);
    if (!dto) return; /* el botón ya está desactivado: nada que mandar */
    setGuardandoForm(true);
    try {
      const r = await AsistenteApi.guardarConfig(dto);
      setConfig(r);
      /* Si se siguió escribiendo mientras se guardaba, eso se conserva */
      setEdicion((e) => (e && e.form !== enviado ? { form: e.form, base: aFormulario(r) } : edicionDe(r)));
      toast(t("asistente.guardado"), "success");
      void recargarEstado();
    } catch (e) {
      toast(textoDeError(e, t), "error");
    } finally {
      setGuardandoForm(false);
    }
  };

  const set = <K extends keyof FormularioAsistente>(k: K, v: FormularioAsistente[K]) =>
    setEdicion((e) => (e ? { ...e, form: { ...e.form, [k]: v } } : e));
  const setSugerencia = (i: number, v: string) =>
    setEdicion((e) => (e ? { ...e, form: { ...e.form, sugerencias: e.form.sugerencias.map((x, j) => (j === i ? v : x)) } } : e));

  const abrir = async (id: string) => {
    try {
      setDetalle(await AsistenteApi.conversacionDetalle(id));
    } catch (e) {
      toast(textoDeError(e, t), "error");
    }
  };

  if (!esSuper) return null;
  if (!config || !form) {
    if (falloConfig && !cargandoConfig) {
      const { titulo, texto } = falloDeCarga(falloConfig, t);
      return (
        <Panel>
          <div className={styles.fallo} role="alert">
            <Icon name="bot" strokeWidth={1.5} aria-hidden />
            <h2 className={styles.falloTitulo}>{titulo}</h2>
            <p className={styles.falloTexto}>{texto}</p>
            <Button onClick={reintentar}>
              <Icon name="refresh" /> {t("asistente.reintentar")}
            </Button>
          </div>
        </Panel>
      );
    }
    return <Esqueleto />;
  }

  const proveedor = config.proveedor;
  const totalPaginas = conversaciones ? Math.max(1, Math.ceil(conversaciones.total / POR_PAGINA)) : 1;

  /* Lo que enseña el chat de prueba. Manda la configuración, que es la
     de este momento (el interruptor se mueve en el acto); el estado del
     backend solo añade «solo clientes». Sin proveedor va primero: es lo
     que impide que la prueba conteste con IA. */
  const situacion: SituacionChat =
    estado?.motivo === "solo_clientes"
      ? "solo_clientes"
      : !proveedor.claveConfigurada || estado?.motivo === "sin_proveedor"
        ? "sin_proveedor"
        : !config.activo
          ? "apagado"
          : "en_linea";
  const nombreProveedor = proveedor.nombre === "anthropic" ? "Anthropic" : proveedor.nombre === "openai" ? "OpenAI" : null;

  return (
    <>
      {errorResumen && <AvisoFallo texto={t("asistente.falloResumen")} onReintentar={() => void recargarResumen()} />}
      {!(errorResumen && !resumen) && (
        <StatGrid>
          <StatCard
            color="teal"
            icon={<Icon name="chat" />}
            label={t("asistente.conversaciones")}
            count={resumen?.conversaciones ?? 0}
            footer={`${cuenta(resumen?.periodoDias ?? 7, "asistente.periodo")} · ${cuenta(resumen?.usuarios ?? 0, "asistente.usuarios")}`}
          />
          <StatCard
            color="green"
            icon={<Icon name="calendar-check" />}
            label={t("asistente.reservas")}
            count={resumen?.reservas ?? 0}
            footer={`${t("asistente.conversion", { n: numero.format(resumen?.conversion ?? 0) })} · ${cuenta(resumen?.extras ?? 0, "asistente.extras")}`}
          />
          <StatCard
            color="blue"
            icon={<Icon name="message" />}
            label={t("asistente.mensajesHoy")}
            count={resumen?.hoy.mensajes ?? 0}
            footer={t("asistente.deTope", { n: numero.format(resumen?.hoy.tope ?? config.topeDiario) })}
          />
          <StatCard
            color="purple"
            icon={<Icon name="bot" />}
            label={t("asistente.tokens")}
            value={numero.format((resumen?.tokens.entrada ?? 0) + (resumen?.tokens.salida ?? 0))}
            footer={
              resumen?.errores
                ? cuenta(resumen.errores, "asistente.errores")
                : t("asistente.tokensDetalle", { e: numero.format(resumen?.tokens.entrada ?? 0), s: numero.format(resumen?.tokens.salida ?? 0) })
            }
          />
        </StatGrid>
      )}

      <div className={styles.rejilla}>
        <Panel>
          <PanelHead
            title={t("asistente.configTitulo")}
            sub={t("asistente.configSub")}
            right={
              <Button size="sm" variant="ghost" onClick={() => void actualizar()} disabled={actualizando}>
                <Icon name="refresh" /> {t("asistente.actualizar")}
              </Button>
            }
          />

          <div className={styles.filaSwitch}>
            <span className={styles.switchTexto}>
              <b>{t("asistente.activo")}</b>
              <span>{t("asistente.activoSub")}</span>
              {resumen && typeof resumen.usuariosConAsistenteActivo === "number" && (
                <span>
                  {resumen.usuariosConAsistenteActivo === 0
                    ? t("asistente.activadosNinguno")
                    : resumen.usuariosConAsistenteActivo === 1
                      ? t("asistente.activadosUno")
                      : t("asistente.activadosPorUsuarios", { n: numero.format(resumen.usuariosConAsistenteActivo) })}
                </span>
              )}
            </span>
            {/* La etiqueta da al interruptor (44×24) un área de toque de 44×44.
                Mientras guarda, cambiarActivo ignora otro toque. */}
            <label className={styles.zonaSwitch} aria-busy={guardandoActivo || undefined}>
              <Switch checked={config.activo} onChange={(v) => void cambiarActivo(v)} label={t("asistente.activo")} />
            </label>
          </div>

          <div className={`${styles.proveedor} ${proveedor.claveConfigurada ? styles.proveedorOk : styles.proveedorMal}`}>
            <Icon name={proveedor.claveConfigurada ? "check" : "key"} aria-hidden />
            <span>
              {proveedor.claveConfigurada ? (
                <>
                  <b>{t("asistente.proveedor")}</b> {[nombreProveedor, config.modelo || proveedor.modelo].filter(Boolean).join(" · ")}
                </>
              ) : (
                <>
                  <b>{t("asistente.sinProveedor")}.</b> {t("asistente.proveedorFalta")}
                </>
              )}
            </span>
          </div>

          <div className={styles.formulario}>
            <div className={styles.campo}>
              <label htmlFor="as-nombre">{t("asistente.nombre")}</label>
              <input
                id="as-nombre"
                value={form.nombre}
                maxLength={LIMITES.nombre.max}
                aria-invalid={errores.nombre ? true : undefined}
                aria-describedby={describe(errores.nombre && "as-nombre-error")}
                onChange={(e) => set("nombre", e.target.value)}
              />
              {errores.nombre && (
                <span id="as-nombre-error" className={styles.error}>
                  {t("asistente.errorMinimo", { n: LIMITES.nombre.min })}
                </span>
              )}
            </div>
            <div className={styles.campo}>
              <label htmlFor="as-saludo">{t("asistente.saludo")}</label>
              <textarea
                id="as-saludo"
                rows={2}
                value={form.saludo}
                maxLength={LIMITES.saludo.max}
                aria-invalid={errores.saludo ? true : undefined}
                aria-describedby={describe("as-saludo-ayuda", errores.saludo && "as-saludo-error")}
                onChange={(e) => set("saludo", e.target.value)}
              />
              {errores.saludo && (
                <span id="as-saludo-error" className={styles.error}>
                  {t("asistente.errorMinimo", { n: LIMITES.saludo.min })}
                </span>
              )}
              <span id="as-saludo-ayuda" className={styles.ayuda}>{t("asistente.saludoAyuda")}</span>
            </div>
            <fieldset className={styles.campo}>
              <legend>{t("asistente.sugerencias")}</legend>
              <div className={styles.dosColumnas}>
                {form.sugerencias.map((s, i) => (
                  <input
                    key={i}
                    value={s}
                    maxLength={LIMITES.sugerencia.max}
                    aria-label={t("asistente.sugerencia", { n: i + 1 })}
                    aria-describedby="as-sugerencias-ayuda"
                    placeholder={t("asistente.sugerencia", { n: i + 1 })}
                    onChange={(e) => setSugerencia(i, e.target.value)}
                  />
                ))}
              </div>
              <span id="as-sugerencias-ayuda" className={styles.ayuda}>{t("asistente.sugerenciasAyuda")}</span>
            </fieldset>
            <div className={styles.campo}>
              <label htmlFor="as-ind">{t("asistente.indicaciones")}</label>
              <textarea
                id="as-ind"
                rows={3}
                value={form.indicaciones}
                maxLength={LIMITES.indicaciones.max}
                placeholder={t("asistente.indicacionesPh")}
                aria-describedby="as-ind-ayuda"
                onChange={(e) => set("indicaciones", e.target.value)}
              />
              <span id="as-ind-ayuda" className={styles.ayuda}>{t("asistente.indicacionesAyuda")}</span>
            </div>

            <p className={styles.subtitulo}>{t("asistente.limites")}</p>
            <div className={styles.tresColumnas}>
              {(
                [
                  ["topeUsuarioDia", "as-tu", "asistente.topeUsuario"],
                  ["topeDiario", "as-td", "asistente.topeDiario"],
                  ["diasRetencion", "as-dr", "asistente.retencion"],
                ] as const
              ).map(([campo, id, etiqueta]) => (
                <div key={campo} className={styles.campo}>
                  <label htmlFor={id}>{t(etiqueta)}</label>
                  <input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={LIMITES[campo].min}
                    max={LIMITES[campo].max}
                    step={1}
                    required
                    value={form[campo]}
                    aria-invalid={errores[campo] ? true : undefined}
                    aria-describedby={describe(errores[campo] && `${id}-error`)}
                    onChange={(e) => set(campo, e.target.value)}
                  />
                  {errores[campo] && (
                    <span id={`${id}-error`} className={styles.error}>
                      {t("asistente.errorEntero", { min: numero.format(LIMITES[campo].min), max: numero.format(LIMITES[campo].max) })}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div className={styles.campo}>
              <label htmlFor="as-mod">{t("asistente.modelo")}</label>
              <input
                id="as-mod"
                value={form.modelo}
                maxLength={LIMITES.modelo.max}
                placeholder={proveedor.modelo ?? ""}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                aria-invalid={errores.modelo ? true : undefined}
                aria-describedby={describe(errores.modelo && "as-mod-error", "as-mod-ayuda")}
                onChange={(e) => set("modelo", e.target.value)}
              />
              {errores.modelo && (
                <span id="as-mod-error" className={styles.error}>
                  {t("asistente.errorModeloNombre")}
                </span>
              )}
              <span id="as-mod-ayuda" className={styles.ayuda}>{t("asistente.modeloAyuda", { m: proveedor.modelo ?? "—" })}</span>
            </div>
            <div className={styles.filaGuardar}>
              <Button onClick={() => void guardarFormulario()} disabled={guardandoForm || hayErrores}>
                {guardandoForm ? t("common.saving") : t("asistente.guardar")}
              </Button>
              <span className={styles.error} role="status">
                {hayErrores ? t("asistente.corrigeCampos") : ""}
              </span>
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHead title={t("asistente.pruebaTitulo")} sub={t("asistente.pruebaSub")} />
          <ChatPrueba
            nombre={estado?.nombre ?? config.nombre}
            saludo={estado?.saludo ?? config.saludo}
            sugerencias={estado ? estado.sugerencias : config.sugerencias}
            situacion={situacion}
          />
        </Panel>
      </div>

      <Panel className={styles.conversaciones} style={{ marginTop: 20 }}>
        <PanelHead title={t("asistente.convTitulo")} sub={cuenta(config.diasRetencion, "asistente.convSub")} />
        <Toolbar>
          <FilterGroup>
            <SearchBox compact value={qEscrita} onChange={setQEscrita} placeholder={t("asistente.buscar")} />
            <FilterSelect
              value={canal}
              onChange={(v) => {
                setCanal(v as typeof canal);
                setPagina(1);
              }}
              icon="chat"
              label={t("asistente.canal")}
              options={[
                { value: "", label: t("asistente.canalTodos") },
                { value: "APP", label: t("asistente.canalApp") },
                { value: "PRUEBA", label: t("asistente.canalPrueba") },
              ]}
            />
          </FilterGroup>
        </Toolbar>

        {errorConvs && <AvisoFallo texto={t("asistente.falloConversaciones")} onReintentar={() => void recargarConversaciones()} />}
        {cargandoConvs && !conversaciones ? (
          <SkTable cols={5} rows={5} person={0} />
        ) : !conversaciones ? null : conversaciones.items.length === 0 ? (
          <EmptyState icon="chat" title={t("asistente.vacio")} />
        ) : (
          <DataTable
            headers={[t("asistente.colUsuario"), t("asistente.colUltimo"), t("asistente.colTurnos"), t("asistente.colReservas"), t("asistente.colFecha"), ""]}
            resetKey={`${pagina}-${canal}-${q}`}
            paginacion={{
              pagina,
              totalPaginas,
              total: conversaciones.total,
              desde: (pagina - 1) * POR_PAGINA + 1,
              hasta: Math.min(pagina * POR_PAGINA, conversaciones.total),
              irA: setPagina,
            }}
          >
            {conversaciones.items.map((c) => (
              <tr key={c.id}>
                <td>
                  <div className={styles.usuario}>
                    <b>{c.usuario.nombre || c.usuario.email}</b>
                    {c.usuario.nombre && <span className={styles.mudo}>{c.usuario.email}</span>}
                    {c.canal === "PRUEBA" && <Badge kind="pendiente">{t("asistente.canalPrueba")}</Badge>}
                  </div>
                </td>
                <td className={styles.ultimo}>
                  {c.ultimo?.error ? (
                    <Badge kind="cancelado" style={{ whiteSpace: "normal" }}>{t("asistente.errorModelo")}</Badge>
                  ) : (
                    c.ultimo?.texto ?? "—"
                  )}
                </td>
                <td>{c.turnos}</td>
                <td>{c.reservas > 0 ? <Badge kind="confirmada">{c.reservas}</Badge> : "0"}</td>
                <td>{fecha(c.updatedAt)}</td>
                <td>
                  <Button size="sm" variant="ghost" onClick={() => void abrir(c.id)}>
                    {t("asistente.ver")}
                  </Button>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Panel>

      <Modal open={!!detalle} onClose={() => setDetalle(null)} maxWidth={640} contentScroll>
        {detalle && (
          <>
            <ModalTitle>{t("asistente.transcripcion", { u: detalle.usuario.nombre || detalle.usuario.email })}</ModalTitle>
            <div className={chatStyles.transcripcion}>
              <MensajesAsistente mensajes={detalle.mensajes} detalle />
            </div>
            <ModalActions>
              <Button variant="ghost" onClick={() => setDetalle(null)}>
                {t("asistente.cerrar")}
              </Button>
            </ModalActions>
          </>
        )}
      </Modal>
    </>
  );
}
