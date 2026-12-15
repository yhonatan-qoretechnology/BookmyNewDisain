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
     · un chat para probarlo en MODO PRUEBA (no reserva de verdad);
     · las conversaciones de los usuarios, para ajustarlo.
============================================================ */
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/constants";
import { AsistenteApi } from "@/api/modules";
import type { ApiConfigAsistente, ApiConversacionAsistenteDetalle, ConfigAsistenteDto } from "@/api/types";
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
import ChatPrueba from "@/components/asistente/ChatPrueba";
import MensajesAsistente from "@/components/asistente/MensajesAsistente";
import chatStyles from "@/components/asistente/asistente.module.css";
import styles from "./asistente-bookmy.module.css";

const POR_PAGINA = 15;

interface Formulario {
  nombre: string;
  saludo: string;
  sugerencias: string[];
  indicaciones: string;
  topeUsuarioDia: string;
  topeDiario: string;
  diasRetencion: string;
  modelo: string;
}

const aFormulario = (c: ApiConfigAsistente): Formulario => ({
  nombre: c.nombre,
  saludo: c.saludo,
  sugerencias: [0, 1, 2, 3].map((i) => c.sugerencias[i] ?? ""),
  indicaciones: c.indicaciones ?? "",
  topeUsuarioDia: String(c.topeUsuarioDia),
  topeDiario: String(c.topeDiario),
  diasRetencion: String(c.diasRetencion),
  modelo: c.modelo ?? "",
});

const entero = (v: string, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};

export default function AsistenteBookmyPage() {
  const router = useRouter();
  const { session } = useSession();
  const { t, locale } = useI18n();
  const { toast } = useUi();
  const esSuper = session?.role === "superadmin";

  useEffect(() => {
    if (session && !esSuper) router.replace(ROUTES.dashboard);
  }, [session, esSuper, router]);

  const { data: resumen, reload: recargarResumen } = useData(
    () => (esSuper ? AsistenteApi.resumen(7) : Promise.resolve(null)),
    [esSuper],
    null
  );
  const { data: config, loading: cargandoConfig, reload: recargarConfig } = useData(
    () => (esSuper ? AsistenteApi.config() : Promise.resolve(null)),
    [esSuper],
    null as ApiConfigAsistente | null
  );
  const { data: estado, reload: recargarEstado } = useData(
    () => (esSuper ? AsistenteApi.estado() : Promise.resolve(null)),
    [esSuper],
    null
  );

  const [form, setForm] = useState<Formulario | null>(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    if (config) setForm(aFormulario(config));
  }, [config]);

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
  const { data: conversaciones, loading: cargandoConvs } = useData(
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

  const guardar = async (cambios: ConfigAsistenteDto, aviso = t("asistente.guardado")) => {
    setGuardando(true);
    try {
      await AsistenteApi.guardarConfig(cambios);
      toast(aviso, "success");
      await Promise.all([recargarConfig(), recargarEstado()]);
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    } finally {
      setGuardando(false);
    }
  };

  const guardarFormulario = () => {
    if (!form) return;
    void guardar({
      nombre: form.nombre.trim(),
      saludo: form.saludo.trim(),
      sugerencias: form.sugerencias.map((s) => s.trim()).filter(Boolean),
      indicaciones: form.indicaciones.trim() || null,
      topeUsuarioDia: entero(form.topeUsuarioDia, 1, 1000),
      topeDiario: entero(form.topeDiario, 1, 1_000_000),
      diasRetencion: entero(form.diasRetencion, 1, 3650),
      modelo: form.modelo.trim() || null,
    });
  };

  const abrir = async (id: string) => {
    try {
      setDetalle(await AsistenteApi.conversacionDetalle(id));
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    }
  };

  if (!esSuper) return null;
  if (cargandoConfig && !config) return <Panel><SkTable cols={4} rows={6} person={-1} /></Panel>;
  if (!config || !form) return null;

  const proveedor = config.proveedor;
  const totalPaginas = conversaciones ? Math.max(1, Math.ceil(conversaciones.total / POR_PAGINA)) : 1;
  const set = <K extends keyof Formulario>(k: K, v: Formulario[K]) => setForm({ ...form, [k]: v });

  return (
    <>
      <StatGrid>
        <StatCard
          color="teal"
          icon={<Icon name="chat" />}
          label={t("asistente.conversaciones")}
          count={resumen?.conversaciones ?? 0}
          footer={`${t("asistente.periodo", { n: resumen?.periodoDias ?? 7 })} · ${t("asistente.usuarios", { n: resumen?.usuarios ?? 0 })}`}
        />
        <StatCard
          color="green"
          icon={<Icon name="calendar-check" />}
          label={t("asistente.reservas")}
          count={resumen?.reservas ?? 0}
          footer={t("asistente.conversion", { n: numero.format(resumen?.conversion ?? 0), e: resumen?.extras ?? 0 })}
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
              ? t("asistente.errores", { n: resumen.errores })
              : t("asistente.tokensDetalle", { e: numero.format(resumen?.tokens.entrada ?? 0), s: numero.format(resumen?.tokens.salida ?? 0) })
          }
        />
      </StatGrid>

      <div className={styles.rejilla}>
        <Panel>
          <PanelHead
            title={t("asistente.configTitulo")}
            sub={t("asistente.configSub")}
            right={
              <Button size="sm" variant="ghost" onClick={() => void Promise.all([recargarResumen(), recargarConfig(), recargarEstado()])}>
                <Icon name="refresh" /> {t("asistente.actualizar")}
              </Button>
            }
          />

          <div className={styles.filaSwitch}>
            <span className={styles.switchTexto}>
              <b>{t("asistente.activo")}</b>
              <span>{t("asistente.activoSub")}</span>
              {resumen && (
                <span>
                  {resumen.usuariosConAsistenteActivo === 0
                    ? t("asistente.activadosNinguno")
                    : resumen.usuariosConAsistenteActivo === 1
                      ? t("asistente.activadosUno")
                      : t("asistente.activadosPorUsuarios", { n: resumen.usuariosConAsistenteActivo })}
                </span>
              )}
            </span>
            <Switch
              checked={config.activo}
              onChange={(v) => void guardar({ activo: v })}
              label={t("asistente.activo")}
            />
          </div>

          <div className={`${styles.proveedor} ${proveedor.claveConfigurada ? styles.proveedorOk : styles.proveedorMal}`}>
            <Icon name={proveedor.claveConfigurada ? "check" : "key"} aria-hidden />
            <span>
              <b>{t("asistente.proveedor")}</b>{" "}
              {proveedor.claveConfigurada
                ? `${proveedor.nombre === "anthropic" ? "Anthropic" : "OpenAI"} · ${config.modelo || proveedor.modelo}`
                : t("asistente.proveedorFalta")}
            </span>
          </div>

          <div className={styles.formulario}>
            <div className={styles.campo}>
              <label htmlFor="as-nombre">{t("asistente.nombre")}</label>
              <input id="as-nombre" value={form.nombre} maxLength={60} onChange={(e) => set("nombre", e.target.value)} />
            </div>
            <div className={styles.campo}>
              <label htmlFor="as-saludo">{t("asistente.saludo")}</label>
              <textarea id="as-saludo" rows={2} value={form.saludo} maxLength={400} onChange={(e) => set("saludo", e.target.value)} />
              <span className={styles.ayuda}>{t("asistente.saludoAyuda")}</span>
            </div>
            <fieldset className={styles.campo}>
              <legend>{t("asistente.sugerencias")}</legend>
              <div className={styles.dosColumnas}>
                {form.sugerencias.map((s, i) => (
                  <input
                    key={i}
                    value={s}
                    maxLength={60}
                    aria-label={t("asistente.sugerencia", { n: i + 1 })}
                    placeholder={t("asistente.sugerencia", { n: i + 1 })}
                    onChange={(e) => set("sugerencias", form.sugerencias.map((x, j) => (j === i ? e.target.value : x)))}
                  />
                ))}
              </div>
              <span className={styles.ayuda}>{t("asistente.sugerenciasAyuda")}</span>
            </fieldset>
            <div className={styles.campo}>
              <label htmlFor="as-ind">{t("asistente.indicaciones")}</label>
              <textarea
                id="as-ind"
                rows={3}
                value={form.indicaciones}
                maxLength={1500}
                placeholder={t("asistente.indicacionesPh")}
                onChange={(e) => set("indicaciones", e.target.value)}
              />
              <span className={styles.ayuda}>{t("asistente.indicacionesAyuda")}</span>
            </div>

            <p className={styles.subtitulo}>{t("asistente.limites")}</p>
            <div className={styles.tresColumnas}>
              <div className={styles.campo}>
                <label htmlFor="as-tu">{t("asistente.topeUsuario")}</label>
                <input id="as-tu" type="number" min={1} max={1000} value={form.topeUsuarioDia} onChange={(e) => set("topeUsuarioDia", e.target.value)} />
              </div>
              <div className={styles.campo}>
                <label htmlFor="as-td">{t("asistente.topeDiario")}</label>
                <input id="as-td" type="number" min={1} value={form.topeDiario} onChange={(e) => set("topeDiario", e.target.value)} />
              </div>
              <div className={styles.campo}>
                <label htmlFor="as-dr">{t("asistente.retencion")}</label>
                <input id="as-dr" type="number" min={1} max={3650} value={form.diasRetencion} onChange={(e) => set("diasRetencion", e.target.value)} />
              </div>
            </div>
            <div className={styles.campo}>
              <label htmlFor="as-mod">{t("asistente.modelo")}</label>
              <input id="as-mod" value={form.modelo} maxLength={80} placeholder={proveedor.modelo ?? ""} onChange={(e) => set("modelo", e.target.value)} />
              <span className={styles.ayuda}>{t("asistente.modeloAyuda", { m: proveedor.modelo ?? "—" })}</span>
            </div>
            <div>
              <Button onClick={guardarFormulario} disabled={guardando}>
                {guardando ? t("marketing.guardando") : t("asistente.guardar")}
              </Button>
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHead title={t("asistente.pruebaTitulo")} sub={t("asistente.pruebaSub")} />
          <ChatPrueba estado={estado} />
        </Panel>
      </div>

      <Panel style={{ marginTop: 20 }}>
        <PanelHead title={t("asistente.convTitulo")} sub={t("asistente.convSub", { n: config.diasRetencion })} />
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

        {cargandoConvs && !conversaciones ? (
          <SkTable cols={5} rows={5} person={0} />
        ) : !conversaciones || conversaciones.items.length === 0 ? (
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
