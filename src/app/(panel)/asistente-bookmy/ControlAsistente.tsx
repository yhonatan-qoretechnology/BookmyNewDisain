"use client";
/* ============================================================
   Asistente Bookmy — el control del superadmin
   ------------------------------------------------------------
   La ruta /asistente-bookmy se reparte por rol (page.tsx): esto es
   lo que ve el SUPER_ADMIN. Es la página de antes tal cual, chat de
   prueba incluido, hasta que se convierta en solo control. Si se
   montara para otro rol, no pide nada y vuelve al dashboard.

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
   momento y no toca lo que haya escrito sin guardar. Una lectura
   que llega tarde no pisa lo que ya se guardó.
============================================================ */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import ChatPrueba, { type SituacionChat } from "@/components/asistente/ChatPrueba";
import MensajesAsistente from "@/components/asistente/MensajesAsistente";
import { falloDeCarga, textoDeError } from "@/components/asistente/errores";
import chatStyles from "@/components/asistente/asistente.module.css";
import Esqueleto from "./Esqueleto";
import {
  LIMITES,
  aConfigDto,
  aFormulario,
  mismoFormulario,
  modeloDelServidor,
  modeloEnUso,
  validarFormulario,
  type FormularioAsistente,
} from "./formulario";
import {
  busquedaPorAplicar,
  hayQueVolverAPedir,
  vacioDeLaTabla,
  type CanalConversaciones,
  type VacioTabla,
} from "./conversaciones";
import styles from "./asistente-bookmy.module.css";

const POR_PAGINA = 15;

/** Cuándo se vuelve a pedir el estado tras cambiar el idioma del panel
    (ms): pasado un momento y, por si el guardado del idioma tardó, otra
    vez más tarde. Ver el efecto que lo usa. */
const RELEER_ESTADO_MS = [1000, 5000];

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
      <Button size="sm" variant="ghost" className={styles.botonSuave} onClick={onReintentar}>
        <Icon name="refresh" /> {t("asistente.reintentar")}
      </Button>
    </div>
  );
}

/** Subtítulo de PanelHead con el color de marca legible (el suyo,
    --teal-600, se queda en 3.45:1 sobre blanco). */
const Sub = ({ children }: { children: React.ReactNode }) => <span className={styles.sub}>{children}</span>;

/** La tabla de conversaciones sin filas, con el porqué (vacioDeLaTabla):
    la página se quedó vacía («Ir a la primera página»), nada coincide
    con la búsqueda o el canal («Limpiar filtros») o aún no hay ninguna.
    El aviso va en una región role="status" que sigue montada (vacía)
    mientras hay filas: así un lector de pantalla lo lee cuando aparece.
    El botón va fuera, para que no se lea como parte del aviso. */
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

export default function ControlAsistente() {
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

  /* Las respuestas pueden llegar desordenadas. Una lectura que salió
     antes de que acabara un guardado trae la fila de antes: aplicada,
     el formulario volvería a los valores viejos y el siguiente
     «Guardar» desharía el primero. Por eso cada guardado mueve
     `escrituras` al empezar y al acabar (`guardandoAhora` cuenta los
     que siguen en marcha), y una lectura se descarta si mientras iba
     hubo un guardado o salió otra lectura más nueva. */
  const escrituras = useRef(0);
  const guardandoAhora = useRef(0);
  const lecturas = useRef(0);

  /** Devuelve el error, si lo hubo. */
  const cargarConfig = useCallback(async (): Promise<unknown> => {
    const lectura = ++lecturas.current;
    const marca = escrituras.current;
    setCargandoConfig(true);
    try {
      const c = await AsistenteApi.config();
      /* Llegó tarde: lo que hay en pantalla ya es más nuevo */
      if (lectura !== lecturas.current || marca !== escrituras.current || guardandoAhora.current > 0) return null;
      setConfig(c);
      setFalloConfig(null);
      /* Lo que se haya escrito sin guardar no se toca */
      setEdicion((e) => (e && !mismoFormulario(e.form, e.base) ? e : edicionDe(c)));
      return null;
    } catch (e) {
      /* Si ya salió otra lectura, el error que cuenta es el de esa */
      if (lectura !== lecturas.current) return null;
      setFalloConfig(e);
      return e;
    } finally {
      if (lectura === lecturas.current) setCargandoConfig(false);
    }
  }, []);

  /** El PUT de la configuración, avisando a las lecturas de que hubo un guardado. */
  const guardarEnServidor = async (dto: ConfigAsistenteDto) => {
    escrituras.current++;
    guardandoAhora.current++;
    try {
      return await AsistenteApi.guardarConfig(dto);
    } finally {
      guardandoAhora.current--;
      escrituras.current++;
    }
  };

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
  /* El saludo y los botones de arranque del chat de prueba llegan del
     estado, en el idioma de la cuenta si son los de fábrica. Al cambiar
     el idioma del panel, I18nContext lo guarda en la cuenta a la vez, sin
     esperar: el estado pedido enseguida aún saldría en el de antes. Por
     eso se vuelve a pedir pasado un momento (RELEER_ESTADO_MS). */
  const idiomaDelEstado = useRef(locale);
  useEffect(() => {
    if (!esSuper || locale === idiomaDelEstado.current) return;
    const releer = () => {
      idiomaDelEstado.current = locale;
      void recargarEstado();
    };
    const relojes = RELEER_ESTADO_MS.map((ms) => setTimeout(releer, ms));
    return () => relojes.forEach(clearTimeout);
  }, [esSuper, locale, recargarEstado]);

  /* Conversaciones: búsqueda con un respiro para no pedir en cada tecla */
  const [qEscrita, setQEscrita] = useState("");
  const [q, setQ] = useState("");
  const [canal, setCanal] = useState<CanalConversaciones>("");
  const [pagina, setPagina] = useState(1);
  useEffect(() => {
    /* null: ya es la búsqueda aplicada y no hay nada que esperar (ver
       busquedaPorAplicar en conversaciones.ts) */
    const porAplicar = busquedaPorAplicar(qEscrita, q);
    if (porAplicar === null) return;
    const id = setTimeout(() => {
      setQ(porAplicar);
      setPagina(1);
    }, 350);
    return () => clearTimeout(id);
  }, [qEscrita, q]);
  /* Cada página trae el filtro con el que se pidió: mientras llega la
     siguiente se sigue viendo esta, y su vacío se explica con el suyo. */
  const {
    data: conversaciones,
    loading: cargandoConvs,
    error: errorConvs,
    reload: recargarConversaciones,
  } = useData(
    () =>
      esSuper
        ? AsistenteApi.conversaciones({ pagina, limite: POR_PAGINA, canal, q }).then((r) => ({ ...r, filtro: { q, canal } }))
        : Promise.resolve(null),
    [esSuper, pagina, canal, q],
    null
  );
  /* Los botones del aviso sin filas desaparecen cuando llega la lista y
     el foco se iría al principio de la página: pasa al título
     «Conversaciones», y el siguiente Tab llega al buscador. Al buscador
     mismo no: en un móvil, dar el foco a un campo de texto abre el
     teclado, que taparía la lista que acaba de llegar (y el iPhone,
     además, amplía la página). Sin mover la página. */
  const tituloConversaciones = useRef<HTMLSpanElement>(null);
  const alTitulo = () => tituloConversaciones.current?.focus({ preventScroll: true });
  /* Sin búsqueda ni canal, desde la primera página (y sin esperar el
     respiro). Si la lista ya se pidió así, se vuelve a pedir
     (hayQueVolverAPedir). */
  const limpiarFiltros = () => {
    const volverAPedir = hayQueVolverAPedir({ q, canal, pagina });
    setQEscrita("");
    setQ("");
    setCanal("");
    setPagina(1);
    if (volverAPedir) void recargarConversaciones();
    alTitulo();
  };
  /* La página se quedó vacía: a la primera, con el mismo filtro (si ya
     se está en ella, se vuelve a pedir). */
  const irPrimeraPagina = () => {
    if (pagina === 1) void recargarConversaciones();
    else setPagina(1);
    alTitulo();
  };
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
     y vuelve atrás si el servidor no lo acepta. `activo` es cosa suya:
     mientras guarda, otro toque no hace nada, y el formulario sabe por
     `toquesActivo` si lo movió mientras se guardaba lo demás. */
  const activoGuardando = useRef(false);
  const toquesActivo = useRef(0);
  const cambiarActivo = async (activo: boolean) => {
    if (!config || activoGuardando.current) return;
    activoGuardando.current = true;
    toquesActivo.current++;
    setGuardandoActivo(true);
    setConfig((c) => (c ? { ...c, activo } : c));
    try {
      const r = await guardarEnServidor({ activo });
      setConfig((c) => (c ? { ...c, activo: r.activo, updatedAt: r.updatedAt } : r));
      toast(t(r.activo ? "asistente.encendidoAviso" : "asistente.apagadoAviso"), "success");
      void recargarEstado();
    } catch (e) {
      setConfig((c) => (c ? { ...c, activo: !activo } : c));
      toast(textoDeError(e, t), "error");
    } finally {
      activoGuardando.current = false;
      toquesActivo.current++;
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
    const toques = toquesActivo.current;
    setGuardandoForm(true);
    try {
      const r = await guardarEnServidor(dto);
      /* Este PUT no lleva `activo`. Si el interruptor se tocó mientras
         iba, la fila que vuelve puede traer su valor de antes: manda el
         del interruptor. */
      const conservarActivo = activoGuardando.current || toquesActivo.current !== toques;
      setConfig((c) => (c && conservarActivo ? { ...r, activo: c.activo } : r));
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
        <div className={styles.pagina}>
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
        </div>
      );
    }
    return <Esqueleto />;
  }

  const proveedor = config.proveedor;
  const totalPaginas = conversaciones ? Math.max(1, Math.ceil(conversaciones.total / POR_PAGINA)) : 1;
  const sinFilas = conversaciones && conversaciones.items.length === 0 ? vacioDeLaTabla(conversaciones, t) : null;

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
  /* El modelo que contesta, según lo guardado: si hay uno en la config,
     ese (el del servidor no se nombra como el que se usa); si no, el que
     el backend dice que usa el servidor. */
  const modelo = modeloEnUso(config);
  const textoModelo =
    modelo.origen === "config"
      ? modelo.modelo
      : modelo.modelo
        ? t("asistente.modeloDelServidor", { m: modelo.modelo })
        : t("asistente.modeloPorDefecto");
  const modeloServidor = modeloDelServidor(config);

  return (
    <div className={styles.pagina}>
      {errorResumen && <AvisoFallo texto={t("asistente.falloResumen")} onReintentar={() => void recargarResumen()} />}
      {!(errorResumen && !resumen) && (
        <div className={styles.cifras}>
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
        </div>
      )}

      <div className={styles.rejilla}>
        <Panel>
          <PanelHead
            title={t("asistente.configTitulo")}
            sub={<Sub>{t("asistente.configSub")}</Sub>}
            right={
              <Button size="sm" variant="ghost" className={styles.botonSuave} onClick={() => void actualizar()} disabled={actualizando}>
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
                  <b>{t("asistente.proveedor")}</b> {[nombreProveedor, textoModelo].filter(Boolean).join(" · ")}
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
                placeholder={modeloServidor ? t("asistente.modeloPhServidor", { m: modeloServidor }) : t("asistente.modeloPh")}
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
              <span id="as-mod-ayuda" className={styles.ayuda}>{t("asistente.modeloAyuda")}</span>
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
          <PanelHead title={t("asistente.pruebaTitulo")} sub={<Sub>{t("asistente.pruebaSub")}</Sub>} />
          <ChatPrueba
            nombre={estado?.nombre ?? config.nombre}
            saludo={estado?.saludo ?? config.saludo}
            sugerencias={estado ? estado.sugerencias : config.sugerencias}
            situacion={situacion}
            topeUsuarioDia={config.topeUsuarioDia}
          />
        </Panel>
      </div>

      <Panel className={styles.conversaciones} style={{ marginTop: 20 }}>
        <PanelHead
          title={
            /* Donde va el foco tras los botones del aviso sin filas
               (alTitulo). Con teclado lleva el anillo de siempre
               ([tabindex]:focus-visible, globals.css); con ratón o dedo, no. */
            <span ref={tituloConversaciones} tabIndex={-1}>
              {t("asistente.convTitulo")}
            </span>
          }
          sub={<Sub>{cuenta(config.diasRetencion, "asistente.convSub")}</Sub>}
        />
        <Toolbar>
          <FilterGroup>
            <SearchBox compact value={qEscrita} onChange={setQEscrita} placeholder={t("asistente.buscar")} />
            <FilterSelect
              value={canal}
              onChange={(v) => {
                setCanal(v as CanalConversaciones);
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
        {cargandoConvs && !conversaciones && <SkTable cols={5} rows={5} person={0} />}
        {conversaciones && <AvisoSinFilas vacio={sinFilas} onLimpiar={limpiarFiltros} onPrimeraPagina={irPrimeraPagina} />}
        {conversaciones && conversaciones.items.length > 0 && (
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
            <div className={chatStyles.transcripcion}>
              <MensajesAsistente mensajes={detalle.mensajes} detalle />
            </div>
            <ModalActions>
              <Button variant="ghost" className={styles.botonSuave} onClick={() => setDetalle(null)}>
                {t("asistente.cerrar")}
              </Button>
            </ModalActions>
          </div>
        )}
      </Modal>
    </div>
  );
}
