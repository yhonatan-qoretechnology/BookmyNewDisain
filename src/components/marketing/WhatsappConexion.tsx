"use client";
/* ============================================================
   WhatsappConexion — Campañas → WhatsApp
   ------------------------------------------------------------
   El negocio conecta SU número de WhatsApp para que las campañas
   salgan con su nombre. Dos formas:
     · Meta (API oficial de WhatsApp Business): ID del número y
       token de acceso permanente.
     · Twilio: Account SID, Auth Token y el número.
   El backend comprueba las credenciales con el proveedor antes de
   guardarlas (cifradas) y nunca las devuelve.
   Sin número propio, las campañas salen por el de Bookmy.
   Solo el dueño (o el superadmin) conecta o desconecta.
============================================================ */
import { useState } from "react";
import type { ApiProveedorWhatsapp, ApiWhatsappEstado } from "@/api/types";
import { MarketingApi } from "@/api/modules";
import { useData } from "@/hooks/useData";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Panel, { PanelHead } from "@/components/ui/Panel";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { SkTable } from "@/components/ui/Skeleton";
import { Field } from "@/components/ui/Modal";
import styles from "./marketing.module.css";

const VACIO = { numero: "", sid: "", token: "", phoneId: "", accessToken: "" };

export default function WhatsappConexion({ empresaId }: { empresaId?: number }) {
  const { t, locale } = useI18n();
  const { toast, confirm } = useUi();
  const { session } = useSession();
  const puedeEditar = session?.role === "owner" || session?.role === "superadmin";
  const { data: estado, loading, reload } = useData(
    () => MarketingApi.whatsapp(empresaId).catch(() => null),
    [empresaId],
    null as ApiWhatsappEstado | null
  );
  const [abierto, setAbierto] = useState(false);
  const [proveedor, setProveedor] = useState<ApiProveedorWhatsapp>("META");
  const [f, setF] = useState(VACIO);
  const [conectando, setConectando] = useState(false);

  const campo = (k: keyof typeof VACIO) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  const conectar = async () => {
    setConectando(true);
    try {
      await MarketingApi.conectarWhatsapp(
        proveedor === "META"
          ? { ...(empresaId && { empresaId }), proveedor, metaPhoneNumberId: f.phoneId.trim(), metaAccessToken: f.accessToken.trim() }
          : { ...(empresaId && { empresaId }), proveedor, numero: f.numero.trim(), twilioAccountSid: f.sid.trim(), twilioAuthToken: f.token.trim() }
      );
      toast(t("whatsapp.conectadoOk"), "success");
      setAbierto(false);
      setF(VACIO);
      await reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    } finally {
      setConectando(false);
    }
  };

  const desconectar = () =>
    confirm({
      title: t("whatsapp.desconectarTitulo"),
      message: t("whatsapp.desconectarTexto"),
      confirmLabel: t("whatsapp.desconectar"),
      onConfirm: async () => {
        try {
          await MarketingApi.desconectarWhatsapp(empresaId);
          toast(t("whatsapp.desconectadoOk"), "success");
          await reload();
        } catch (e) {
          toast(e instanceof Error ? e.message : t("common.error"), "error");
        }
      },
    });

  if (loading && !estado) {
    return <Panel><SkTable cols={2} rows={3} person={-1} /></Panel>;
  }

  return (
    <Panel>
      <PanelHead title={t("whatsapp.titulo")} sub={t("whatsapp.sub")} />

      {/* Estado */}
      <div className={styles.waEstado}>
        <span className={`${styles.canalIcono} ${styles.canalWa}`}><Icon name="message" /></span>
        <div className={styles.waEstadoTexto}>
          {estado?.conectado ? (
            <>
              <b>{estado.numero}</b>
              <span>
                {t("whatsapp.conectadoCon", { proveedor: estado.proveedor === "META" ? "Meta" : "Twilio" })}
                {estado.verificadaEn && ` · ${t("whatsapp.verificadoEl", { fecha: new Date(estado.verificadaEn).toLocaleDateString(locale) })}`}
              </span>
            </>
          ) : (
            <>
              <b>{t("whatsapp.sinConectar")}</b>
              <span>{estado?.respaldoBookmy ? t("whatsapp.usaBookmy") : t("whatsapp.sinRespaldo")}</span>
            </>
          )}
        </div>
        <Badge kind={estado?.conectado ? "activo" : "inactivo"}>
          {estado?.conectado ? t("whatsapp.conectado") : t("whatsapp.noConectado")}
        </Badge>
      </div>

      {puedeEditar && !abierto && (
        <div className={styles.pie}>
          {estado?.conectado && (
            <Button variant="ghost" onClick={desconectar}><Icon name="x" /> {t("whatsapp.desconectar")}</Button>
          )}
          <span className={styles.espacio} />
          <Button onClick={() => setAbierto(true)}>
            <Icon name="message" /> {estado?.conectado ? t("whatsapp.cambiar") : t("whatsapp.conectar")}
          </Button>
        </div>
      )}
      {!puedeEditar && <p className={styles.aviso}>{t("whatsapp.soloDueno")}</p>}

      {/* Formulario de conexión */}
      {puedeEditar && abierto && (
        <div style={{ marginTop: 16 }}>
          <h3 className={styles.bloqueTitulo}>{t("whatsapp.comoConectar")}</h3>
          <div className={styles.canales}>
            {(["META", "TWILIO"] as const).map((p) => (
              <button
                key={p}
                type="button"
                className={`${styles.canal} ${proveedor === p ? styles.canalOn : ""}`}
                onClick={() => setProveedor(p)}
                aria-pressed={proveedor === p}
              >
                <span className={`${styles.canalIcono} ${p === "META" ? styles.canalWa : styles.canalMail}`}>
                  <Icon name={p === "META" ? "message" : "phone"} />
                </span>
                <span className={styles.canalTexto}>
                  <b>{p === "META" ? t("whatsapp.meta") : "Twilio"}</b>
                  <span>{p === "META" ? t("whatsapp.metaSub") : t("whatsapp.twilioSub")}</span>
                </span>
                <span className={styles.radio} />
              </button>
            ))}
          </div>

          {proveedor === "META" ? (
            <>
              <p className={styles.bloqueSub}>{t("whatsapp.metaAyuda")}</p>
              <Field label={t("whatsapp.metaPhoneId")} htmlFor="wa-phone-id">
                <input id="wa-phone-id" className={styles.input} inputMode="numeric" value={f.phoneId}
                  onChange={campo("phoneId")} placeholder="123456789012345" autoComplete="off" />
              </Field>
              <Field label={t("whatsapp.metaToken")} htmlFor="wa-token">
                <input id="wa-token" className={styles.input} type="password" value={f.accessToken}
                  onChange={campo("accessToken")} autoComplete="off" />
              </Field>
            </>
          ) : (
            <>
              <p className={styles.bloqueSub}>{t("whatsapp.twilioAyuda")}</p>
              <Field label={t("whatsapp.numero")} htmlFor="wa-numero">
                <input id="wa-numero" className={styles.input} inputMode="tel" value={f.numero}
                  onChange={campo("numero")} placeholder="+34600112233" autoComplete="off" />
              </Field>
              <Field label="Account SID" htmlFor="wa-sid">
                <input id="wa-sid" className={styles.input} value={f.sid} onChange={campo("sid")}
                  placeholder="AC…" autoComplete="off" />
              </Field>
              <Field label="Auth Token" htmlFor="wa-auth">
                <input id="wa-auth" className={styles.input} type="password" value={f.token}
                  onChange={campo("token")} autoComplete="off" />
              </Field>
            </>
          )}
          <p className={styles.aviso}>{t("whatsapp.seguridad")}</p>

          <div className={styles.pie}>
            <Button variant="ghost" onClick={() => { setAbierto(false); setF(VACIO); }} disabled={conectando}>
              ← {t("common.cancel")}
            </Button>
            <span className={styles.espacio} />
            <Button onClick={() => void conectar()} disabled={conectando}>
              <Icon name="check" /> {conectando ? t("whatsapp.verificando") : t("whatsapp.verificarConectar")}
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
