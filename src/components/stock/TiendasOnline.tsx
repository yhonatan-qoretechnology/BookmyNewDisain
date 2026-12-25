"use client";
/* ============================================================
   Stock → Tiendas online (Qore)
   El dueño conecta sus cuentas de vendedor de Amazon y eBay y, con
   «Sincronizar stock», les manda la cantidad de cada producto con SKU
   (la suma de todas sus sedes). Las credenciales viajan una sola vez:
   el backend las comprueba, las guarda cifradas y no las devuelve.
============================================================ */
import { useState } from "react";
import { MarketplacesApi } from "@/api/modules";
import type { ApiCuentaMarketplace, ApiPlataformaMarketplace, ApiSyncMarketplaces } from "@/api/types";
import { useData } from "@/hooks/useData";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge, { Tag } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import Switch from "@/components/ui/Switch";
import MenuAcciones from "@/components/ui/MenuAcciones";
import Modal, { ModalTitle, ModalText, ModalActions, Field } from "@/components/ui/Modal";
import { SkCards } from "@/components/ui/Skeleton";
import styles from "./TiendasOnline.module.css";

const VACIO = { alias: "", vendedorId: "", mercado: "", clientId: "", clientSecret: "", refreshToken: "" };

const AYUDA: Record<ApiPlataformaMarketplace, string> = {
  AMAZON: "https://developer-docs.amazon.com/sp-api/docs/self-authorization",
  EBAY: "https://developer.ebay.com/api-docs/static/oauth-tokens.html",
};

function fecha(iso: string | null, idioma: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(idioma === "en" ? "en-GB" : "es-ES", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
}

export default function TiendasOnline() {
  const { session } = useSession();
  const { toast, confirm } = useUi();
  const { t, locale } = useI18n();
  const empresaId = session?.role === "superadmin" ? Number(session.negocioId) || undefined : undefined;

  const { data, loading, reload } = useData(
    () => MarketplacesApi.listar(empresaId).catch(() => null),
    [empresaId],
    null
  );
  const { data: mercados } = useData(() => MarketplacesApi.mercados().catch(() => null), [], null);

  /* ── Alta / edición ─────────────────────────────────────── */
  const [modal, setModal] = useState<{ plataforma: ApiPlataformaMarketplace; cuenta: ApiCuentaMarketplace | null } | null>(null);
  const [form, setForm] = useState(VACIO);
  const [guardando, setGuardando] = useState(false);
  const set = (k: keyof typeof VACIO, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const abrir = (plataforma: ApiPlataformaMarketplace, cuenta: ApiCuentaMarketplace | null = null) => {
    setForm(cuenta
      ? { ...VACIO, alias: cuenta.alias, vendedorId: cuenta.vendedorId, mercado: cuenta.mercado }
      : { ...VACIO, alias: plataforma === "AMAZON" ? "Amazon" : "eBay", mercado: mercados?.[plataforma]?.[0]?.id ?? "" });
    setModal({ plataforma, cuenta });
  };

  const guardar = async () => {
    if (!modal) return;
    const nueva = !modal.cuenta;
    if (!form.alias.trim() || !form.vendedorId.trim() || !form.mercado
      || (nueva && (!form.clientId.trim() || !form.clientSecret.trim() || !form.refreshToken.trim()))) {
      toast(t("tiendasOnline.faltanDatos"), "error");
      return;
    }
    setGuardando(true);
    try {
      if (modal.cuenta) {
        await MarketplacesApi.actualizar(modal.cuenta.id, {
          alias: form.alias.trim(), vendedorId: form.vendedorId.trim(), mercado: form.mercado,
          ...(form.clientId.trim() && { clientId: form.clientId.trim() }),
          ...(form.clientSecret.trim() && { clientSecret: form.clientSecret.trim() }),
          ...(form.refreshToken.trim() && { refreshToken: form.refreshToken.trim() }),
          empresaId,
        });
      } else {
        await MarketplacesApi.crear({ plataforma: modal.plataforma, ...form, empresaId });
      }
      toast(t(nueva ? "tiendasOnline.conectada" : "tiendasOnline.guardada"), "success");
      setModal(null);
      await reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Error", "error");
    } finally {
      setGuardando(false);
    }
  };

  const activar = async (c: ApiCuentaMarketplace, activa: boolean) => {
    try {
      await MarketplacesApi.actualizar(c.id, { activa, empresaId });
      await reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Error", "error");
    }
  };

  const desconectar = (c: ApiCuentaMarketplace) => {
    confirm({
      title: t("tiendasOnline.desconectarTitulo", { alias: c.alias }),
      message: t("tiendasOnline.desconectarMsg"),
      confirmLabel: t("tiendasOnline.desconectar"),
      onConfirm: () => {
        void MarketplacesApi.borrar(c.id, empresaId)
          .then(() => reload())
          .catch((e) => toast(e instanceof Error ? e.message : "Error", "error"));
      },
    });
  };

  /* ── Sincronizar ────────────────────────────────────────── */
  const [sincronizando, setSincronizando] = useState<number | "todas" | null>(null);
  const [resultado, setResultado] = useState<ApiSyncMarketplaces | null>(null);

  const sincronizar = async (cuentaId?: number) => {
    setSincronizando(cuentaId ?? "todas");
    try {
      const r = await MarketplacesApi.sincronizar(empresaId, cuentaId);
      setResultado(r);
      const todoBien = r.resultados.every((x) => x.ok);
      toast(t(todoBien ? "tiendasOnline.syncOk" : "tiendasOnline.syncConErrores"), todoBien ? "success" : "error");
      await reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Error", "error");
    } finally {
      setSincronizando(null);
    }
  };

  const cuentas = data?.cuentas ?? [];
  const nombreMercado = (c: ApiCuentaMarketplace) =>
    mercados?.[c.plataforma]?.find((m) => m.id === c.mercado)?.nombre ?? c.mercado;
  const hayActivas = cuentas.some((c) => c.activa);

  return (
    <>
      <Panel>
        <PanelHead
          title={t("tiendasOnline.titulo")}
          sub={t("tiendasOnline.sub")}
        />
        <div className={styles.cabecera}>
          <div className={styles.resumen}>
            <Tag>{t("tiendasOnline.conSku", { n: data?.productosConSku ?? 0 })}</Tag>
            {(data?.productosSinSku ?? 0) > 0 && (
              <span className={styles.aviso}>{t("tiendasOnline.sinSku", { n: data?.productosSinSku ?? 0 })}</span>
            )}
          </div>
          <div className={styles.acciones}>
            <Button variant="ghost" onClick={() => abrir("AMAZON")}>
              <Icon name="plus" /> {t("tiendasOnline.conectarAmazon")}
            </Button>
            <Button variant="ghost" onClick={() => abrir("EBAY")}>
              <Icon name="plus" /> {t("tiendasOnline.conectarEbay")}
            </Button>
            <Button onClick={() => void sincronizar()} disabled={!hayActivas || sincronizando !== null}>
              <Icon name="loader" /> {sincronizando === "todas" ? t("tiendasOnline.sincronizando") : t("tiendasOnline.sincronizar")}
            </Button>
          </div>
        </div>

        {loading && !data ? (
          <SkCards count={2} />
        ) : cuentas.length === 0 ? (
          <EmptyState icon="box" title={t("tiendasOnline.vacioTitulo")} message={t("tiendasOnline.vacioMsg")} />
        ) : (
          <div className={styles.grid}>
            {cuentas.map((c) => (
              <article key={c.id} className={`${styles.card} ${c.activa ? "" : styles.inactiva}`}>
                <header className={styles.cardHead}>
                  <span className={`${styles.logo} ${c.plataforma === "AMAZON" ? styles.amazon : styles.ebay}`}>
                    {c.plataforma === "AMAZON" ? "a" : "e"}
                  </span>
                  <span className={styles.cardTitulo}>
                    <b>{c.alias}</b>
                    <span>{nombreMercado(c)} · {c.vendedorId}</span>
                  </span>
                  <MenuAcciones
                    etiqueta={t("tiendasOnline.masAcciones", { alias: c.alias })}
                    acciones={[
                      { etiqueta: t("tiendasOnline.editar"), icono: "edit", onClick: () => abrir(c.plataforma, c) },
                      { etiqueta: t("tiendasOnline.desconectar"), icono: "trash", peligro: true, onClick: () => desconectar(c) },
                    ]}
                  />
                </header>
                <div className={styles.estado}>
                  {c.ultimaSincronizacion ? (
                    <>
                      <Badge kind={c.ultimoOk ? "activo" : "cancelado"}>
                        {c.ultimoOk ? t("tiendasOnline.ok") : t("tiendasOnline.conErrores")}
                      </Badge>
                      <span>{t("tiendasOnline.ultima", { fecha: fecha(c.ultimaSincronizacion, locale) })}</span>
                    </>
                  ) : (
                    <Badge kind="pendiente">{t("tiendasOnline.nunca")}</Badge>
                  )}
                </div>
                {c.ultimoResultado && <p className={styles.detalle}>{c.ultimoResultado}</p>}
                <footer className={styles.cardPie}>
                  <label className={styles.activa}>
                    <Switch checked={c.activa} onChange={(v) => void activar(c, v)} label={t("tiendasOnline.activa")} />
                    {t("tiendasOnline.activa")}
                  </label>
                  <Button size="sm" variant="ghost" disabled={!c.activa || sincronizando !== null} onClick={() => void sincronizar(c.id)}>
                    <Icon name="loader" /> {sincronizando === c.id ? t("tiendasOnline.sincronizando") : t("tiendasOnline.sincronizarEsta")}
                  </Button>
                </footer>
              </article>
            ))}
          </div>
        )}

        {resultado && resultado.resultados.some((r) => r.fallidos.length > 0) && (
          <div className={styles.fallos}>
            <b>{t("tiendasOnline.fallosTitulo")}</b>
            <ul>
              {resultado.resultados.flatMap((r) =>
                r.fallidos.slice(0, 10).map((f) => (
                  <li key={`${r.cuentaId}-${f.sku}`}><code>{f.sku}</code> · {r.alias}: {f.error}</li>
                ))
              )}
            </ul>
          </div>
        )}
      </Panel>

      <Modal open={!!modal} onClose={() => !guardando && setModal(null)}>
        {modal && (
          <>
            <ModalTitle>
              {modal.cuenta
                ? t("tiendasOnline.editarTitulo", { alias: modal.cuenta.alias })
                : t(modal.plataforma === "AMAZON" ? "tiendasOnline.conectarAmazon" : "tiendasOnline.conectarEbay")}
            </ModalTitle>
            <ModalText>
              {t(modal.plataforma === "AMAZON" ? "tiendasOnline.ayudaAmazon" : "tiendasOnline.ayudaEbay")}{" "}
              <a href={AYUDA[modal.plataforma]} target="_blank" rel="noreferrer">{t("tiendasOnline.guia")}</a>
            </ModalText>
            <Field label={t("tiendasOnline.alias")} htmlFor="mk-alias">
              <input id="mk-alias" value={form.alias} maxLength={80} onChange={(e) => set("alias", e.target.value)} />
            </Field>
            <div className={styles.fila}>
              <Field label={t(modal.plataforma === "AMAZON" ? "tiendasOnline.sellerId" : "tiendasOnline.usuarioEbay")} htmlFor="mk-vendedor">
                <input id="mk-vendedor" value={form.vendedorId} maxLength={80} onChange={(e) => set("vendedorId", e.target.value)} />
              </Field>
              <Field label={t("tiendasOnline.mercado")} htmlFor="mk-mercado">
                <select id="mk-mercado" value={form.mercado} onChange={(e) => set("mercado", e.target.value)}>
                  {(mercados?.[modal.plataforma] ?? []).map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </select>
              </Field>
            </div>
            {modal.cuenta && <p className={styles.nota}>{t("tiendasOnline.credencialesGuardadas")}</p>}
            <div className={styles.fila}>
              <Field label={t("tiendasOnline.clientId")} htmlFor="mk-cid">
                <input id="mk-cid" value={form.clientId} autoComplete="off" onChange={(e) => set("clientId", e.target.value)} />
              </Field>
              <Field label={t("tiendasOnline.clientSecret")} htmlFor="mk-secret">
                <input id="mk-secret" type="password" value={form.clientSecret} autoComplete="new-password" onChange={(e) => set("clientSecret", e.target.value)} />
              </Field>
            </div>
            <Field label={t("tiendasOnline.refreshToken")} htmlFor="mk-token">
              <input id="mk-token" type="password" value={form.refreshToken} autoComplete="new-password" onChange={(e) => set("refreshToken", e.target.value)} />
            </Field>
            <ModalActions>
              <Button variant="ghost" onClick={() => setModal(null)} disabled={guardando}>{t("common.cancel")}</Button>
              <Button onClick={() => void guardar()} disabled={guardando}>
                {guardando ? t("tiendasOnline.comprobando") : modal.cuenta ? t("common.save") : t("tiendasOnline.conectar")}
              </Button>
            </ModalActions>
          </>
        )}
      </Modal>
    </>
  );
}
