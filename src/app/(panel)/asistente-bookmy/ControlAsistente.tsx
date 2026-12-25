"use client";
/* ============================================================
   Asistente Bookmy — el control del superadmin
   ------------------------------------------------------------
   La ruta /asistente-bookmy se reparte por rol (page.tsx): esto es
   lo que ve el SUPER_ADMIN. Solo control: ya no hay chat de prueba
   ni modo prueba. Si se montara para otro rol, no pide nada y vuelve
   al dashboard.

   El asistente tiene dos caras: el de la app, que cada cliente
   enciende en sus ajustes, y el del panel, que usan el dueño y los
   administradores de sede con Pro o Platino. Aquí se gobierna para
   toda la plataforma:
     · el uso de la IA en la app y en el panel, lado a lado, con el
       gasto estimado y los mensajes de hoy frente al tope
       (control/UsoDelAsistente.tsx);
     · los dos interruptores generales, el nombre, el saludo y los
       botones de la app, las indicaciones, los topes, la retención
       y el modelo;
     · el uso por negocio, con un interruptor para apagárselo a uno
       solo (control/UsoPorNegocio.tsx);
     · las conversaciones de la app, del panel y las pruebas antiguas
       (control/Conversaciones.tsx).
   Todo se pide a la vez al entrar: los datos de cada tabla van en su
   hook (control/use*.ts), que se llama aquí arriba.

   El formulario solo se guarda si todo vale (formulario.ts): un
   número vacío ya no se convierte en 1. Cada interruptor guarda al
   momento y no toca lo que haya escrito sin guardar. Una lectura
   que llega tarde no pisa lo que ya se guardó.
============================================================ */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/constants";
import { AsistenteApi } from "@/api/modules";
import type { ApiConfigAsistente, ConfigAsistenteDto } from "@/api/types";
import { useData } from "@/hooks/useData";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Switch from "@/components/ui/Switch";
import { falloDeCarga, textoDeError } from "@/components/asistente/errores";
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
import { Sub } from "./control/Avisos";
import UsoDelAsistente from "./control/UsoDelAsistente";
import UsoPorNegocio from "./control/UsoPorNegocio";
import Conversaciones from "./control/Conversaciones";
import { useUsoPorNegocio } from "./control/useUsoPorNegocio";
import { useConversaciones } from "./control/useConversaciones";
import styles from "./asistente-bookmy.module.css";

/** Los días del resumen de las tarjetas de uso. */
const DIAS_RESUMEN = 7;

/** Los dos interruptores generales: `activo`, el de la app de los
    clientes, y `activoNegocios`, el del panel de los negocios. */
type Interruptor = "activo" | "activoNegocios";
const INTERRUPTORES: Interruptor[] = ["activo", "activoNegocios"];
const AVISO_INTERRUPTOR: Record<Interruptor, { encendido: string; apagado: string }> = {
  activo: { encendido: "asistente.encendidoAviso", apagado: "asistente.apagadoAviso" },
  activoNegocios: { encendido: "asistente.encendidoNegociosAviso", apagado: "asistente.apagadoNegociosAviso" },
};
const SIN_GUARDAR: Record<Interruptor, boolean> = { activo: false, activoNegocios: false };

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

/** Un interruptor general con su explicación. La etiqueta da al
    interruptor (44×24) un área de toque de 44×44; mientras guarda,
    otro toque no hace nada. */
function FilaInterruptor({
  titulo,
  texto,
  extra,
  checked,
  guardando,
  onChange,
}: {
  titulo: string;
  texto: string;
  extra: string | null;
  checked: boolean;
  guardando: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className={styles.filaSwitch}>
      <span className={styles.switchTexto}>
        <b>{titulo}</b>
        <span>{texto}</span>
        {extra && <span>{extra}</span>}
      </span>
      <label className={styles.zonaSwitch} aria-busy={guardando || undefined}>
        <Switch checked={checked} onChange={onChange} label={titulo} />
      </label>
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
    () => (esSuper ? AsistenteApi.resumen(DIAS_RESUMEN) : Promise.resolve(null)),
    [esSuper],
    null
  );

  /* Las dos tablas piden sus datos ya, a la vez que la configuración */
  const negocios = useUsoPorNegocio(esSuper);
  const conversaciones = useConversaciones(esSuper);

  const numero = useMemo(() => new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES"), [locale]);

  /* ── Recargar ─────────────────────────────────────────────── */
  const [actualizando, setActualizando] = useState(false);
  const actualizar = async () => {
    setActualizando(true);
    const [fallo] = await Promise.all([cargarConfig(), recargarResumen(), negocios.reload(), conversaciones.reload()]);
    setActualizando(false);
    if (fallo) toast(textoDeError(fallo, t), "error");
  };
  const reintentar = () => {
    void Promise.all([cargarConfig(), recargarResumen(), negocios.reload(), conversaciones.reload()]);
  };

  /* ── Guardar ──────────────────────────────────────────────── */
  const [guardandoForm, setGuardandoForm] = useState(false);
  const [guardandoInterruptor, setGuardandoInterruptor] = useState(SIN_GUARDAR);

  /* Cada interruptor guarda al momento y SOLO cambia lo suyo: lo
     escrito en el formulario sin guardar se queda como está. Se mueve
     en el acto y vuelve atrás si el servidor no lo acepta. Mientras
     guarda, otro toque en el mismo no hace nada, y el formulario sabe
     por `toquesInterruptor` si se movió mientras se guardaba lo demás. */
  const interruptorEnCurso = useRef({ ...SIN_GUARDAR });
  const toquesInterruptor = useRef<Record<Interruptor, number>>({ activo: 0, activoNegocios: 0 });
  const cambiarInterruptor = async (campo: Interruptor, valor: boolean) => {
    if (!config || interruptorEnCurso.current[campo]) return;
    interruptorEnCurso.current[campo] = true;
    toquesInterruptor.current[campo]++;
    setGuardandoInterruptor((g) => ({ ...g, [campo]: true }));
    setConfig((c) => (c ? { ...c, [campo]: valor } : c));
    const dto: ConfigAsistenteDto = campo === "activo" ? { activo: valor } : { activoNegocios: valor };
    try {
      const r = await guardarEnServidor(dto);
      setConfig((c) => (c ? { ...c, [campo]: r[campo], updatedAt: r.updatedAt } : r));
      toast(t(r[campo] ? AVISO_INTERRUPTOR[campo].encendido : AVISO_INTERRUPTOR[campo].apagado), "success");
    } catch (e) {
      setConfig((c) => (c ? { ...c, [campo]: !valor } : c));
      toast(textoDeError(e, t), "error");
    } finally {
      interruptorEnCurso.current[campo] = false;
      toquesInterruptor.current[campo]++;
      setGuardandoInterruptor((g) => ({ ...g, [campo]: false }));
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
    const toques = { ...toquesInterruptor.current };
    setGuardandoForm(true);
    try {
      const r = await guardarEnServidor(dto);
      /* Este PUT no lleva los interruptores. Si alguno se tocó mientras
         iba, la fila que vuelve puede traer su valor de antes: manda el
         del interruptor. */
      const conservar = INTERRUPTORES.filter(
        (k) => interruptorEnCurso.current[k] || toquesInterruptor.current[k] !== toques[k]
      );
      setConfig((c) => {
        if (!c || conservar.length === 0) return r;
        const siguiente = { ...r };
        for (const k of conservar) siguiente[k] = c[k];
        return siguiente;
      });
      /* Si se siguió escribiendo mientras se guardaba, eso se conserva */
      setEdicion((e) => (e && e.form !== enviado ? { form: e.form, base: aFormulario(r) } : edicionDe(r)));
      toast(t("asistente.guardado"), "success");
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

  /* Debajo de cada interruptor, cuánta gente lo usa */
  const activados = resumen && typeof resumen.usuariosConAsistenteActivo === "number" ? resumen.usuariosConAsistenteActivo : null;
  const textoActivados =
    activados === null
      ? null
      : activados === 0
        ? t("asistente.activadosNinguno")
        : activados === 1
          ? t("asistente.activadosUno")
          : t("asistente.activadosPorUsuarios", { n: numero.format(activados) });
  const conUso = resumen?.negocio ? resumen.negocio.negociosConUso : null;
  const textoConUso =
    conUso === null || !resumen
      ? null
      : t(conUso === 0 ? "asistente.negociosUsaronNinguno" : conUso === 1 ? "asistente.negociosUsaronUno" : "asistente.negociosUsaron", {
          n: numero.format(conUso),
          d: numero.format(resumen.periodoDias),
        });

  return (
    <div className={styles.pagina}>
      <UsoDelAsistente
        resumen={resumen}
        error={errorResumen}
        onReintentar={() => void recargarResumen()}
        topeUsuarioDia={config.topeUsuarioDia}
        topeNegocioDia={typeof config.topeNegocioDia === "number" ? config.topeNegocioDia : null}
      />

      <Panel className={styles.seccion}>
        <PanelHead
          title={t("asistente.configTitulo")}
          sub={<Sub>{t("asistente.configSub")}</Sub>}
          right={
            <Button size="sm" variant="ghost" className={styles.botonSuave} onClick={() => void actualizar()} disabled={actualizando}>
              <Icon name="refresh" /> {t("asistente.actualizar")}
            </Button>
          }
        />

        <div className={styles.interruptores}>
          <FilaInterruptor
            titulo={t("asistente.activo")}
            texto={t("asistente.activoSub")}
            extra={textoActivados}
            checked={config.activo}
            guardando={guardandoInterruptor.activo}
            onChange={(v) => void cambiarInterruptor("activo", v)}
          />
          <FilaInterruptor
            titulo={t("asistente.activoNegocios")}
            texto={t("asistente.activoNegociosSub")}
            extra={textoConUso}
            checked={config.activoNegocios === true}
            guardando={guardandoInterruptor.activoNegocios}
            onChange={(v) => void cambiarInterruptor("activoNegocios", v)}
          />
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

        <div className={styles.configRejilla}>
          {/* Lo que dice: el nombre (app y panel), el saludo y los botones
              de la app (los del panel son fijos) y las indicaciones */}
          <div className={styles.formulario}>
            <p className={styles.subtitulo}>{t("asistente.textos")}</p>
            <div className={styles.campo}>
              <label htmlFor="as-nombre">{t("asistente.nombre")}</label>
              <input
                id="as-nombre"
                value={form.nombre}
                maxLength={LIMITES.nombre.max}
                aria-invalid={errores.nombre ? true : undefined}
                aria-describedby={describe(errores.nombre && "as-nombre-error", "as-nombre-ayuda")}
                onChange={(e) => set("nombre", e.target.value)}
              />
              {errores.nombre && (
                <span id="as-nombre-error" className={styles.error}>
                  {t("asistente.errorMinimo", { n: LIMITES.nombre.min })}
                </span>
              )}
              <span id="as-nombre-ayuda" className={styles.ayuda}>{t("asistente.nombreAyuda")}</span>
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
          </div>

          {/* Topes, retención y modelo: valen para la app y el panel */}
          <div className={styles.formulario}>
            <p className={styles.subtitulo}>{t("asistente.limites")}</p>
            <div className={styles.limites}>
              {(
                [
                  ["topeUsuarioDia", "as-tu", "asistente.topeUsuario"],
                  ["topeNegocioDia", "as-tn", "asistente.topeNegocio"],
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
                    aria-describedby={describe(errores[campo] && `${id}-error`, "as-limites-ayuda")}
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
            <span id="as-limites-ayuda" className={styles.ayuda}>{t("asistente.limitesAyuda")}</span>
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
          </div>
        </div>

        <div className={styles.filaGuardar}>
          <Button onClick={() => void guardarFormulario()} disabled={guardandoForm || hayErrores}>
            {guardandoForm ? t("common.saving") : t("asistente.guardar")}
          </Button>
          <span className={styles.error} role="status">
            {hayErrores ? t("asistente.corrigeCampos") : ""}
          </span>
        </div>
      </Panel>

      <UsoPorNegocio uso={negocios} onVerConversaciones={conversaciones.verNegocio} />

      <Conversaciones conv={conversaciones} diasRetencion={config.diasRetencion} />
    </div>
  );
}
