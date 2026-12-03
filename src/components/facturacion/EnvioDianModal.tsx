"use client";
/* ============================================================
   EnvioDianModal — envío de facturas a la DIAN con animación
   ------------------------------------------------------------
   Al abrirse manda las facturas (POST /payments/dian/enviar) y,
   mientras el servidor responde, enseña la escena: el documento
   a la izquierda, un arco hasta el servidor de la DIAN a la
   derecha y hojas que viajan por él. Los pasos (preparar, firmar,
   transmitir, confirmar) avanzan solos. La escena dura al menos
   ~3 s aunque el servidor conteste antes, para que se lea.
   Después: «Envío con éxito a la DIAN» con el grupo creado y un
   botón a la vista de Facturas Electrónicas. Si falla, el error y
   «Reintentar».
============================================================ */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import type { ApiEnvioDian } from "@/api/types";
import { FacturasController, type Factura } from "@/controllers/FacturacionControllers";
import { useI18n } from "@/i18n";
import styles from "./EnvioDianModal.module.css";

const DURACION_MINIMA = 3200;
const PASOS = ["pasoPreparando", "pasoFirmando", "pasoTransmitiendo", "pasoConfirmando"] as const;

type Fase = "enviando" | "exito" | "error";

export default function EnvioDianModal({
  facturas,
  onClose,
  onEnviado,
  onVerElectronicas,
  fmtMoneda,
}: {
  /** Facturas a enviar; null = cerrado */
  facturas: Factura[] | null;
  onClose: () => void;
  /** Se llama en cuanto el servidor confirma (para recargar la lista) */
  onEnviado: (grupos: ApiEnvioDian[]) => void;
  onVerElectronicas: () => void;
  fmtMoneda: (n: number) => string;
}) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [fase, setFase] = useState<Fase>("enviando");
  const [paso, setPaso] = useState(0);
  const [grupos, setGrupos] = useState<ApiEnvioDian[]>([]);
  const [error, setError] = useState("");
  const [intento, setIntento] = useState(0);
  const onEnviadoRef = useRef(onEnviado);
  onEnviadoRef.current = onEnviado;

  const open = !!facturas && facturas.length > 0;
  const total = (facturas ?? []).reduce((s, f) => s + f.total, 0);

  useEffect(() => {
    if (!open || !facturas) return;
    let vivo = true;
    setFase("enviando");
    setPaso(0);
    setError("");
    const minimo = reduce ? 600 : DURACION_MINIMA;
    const reloj = window.setInterval(() => setPaso((p) => Math.min(p + 1, PASOS.length - 1)), minimo / PASOS.length);
    const inicio = performance.now();
    const ids = facturas.map((f) => f.apiId).filter((n): n is number => typeof n === "number");
    FacturasController.enviarDian(ids)
      .then(async (res) => {
        const falta = minimo - (performance.now() - inicio);
        if (falta > 0) await new Promise((r) => setTimeout(r, falta));
        if (!vivo) return;
        setGrupos(res);
        setPaso(PASOS.length);
        setFase("exito");
        onEnviadoRef.current(res);
      })
      .catch(async (e: unknown) => {
        const falta = Math.min(1200, minimo - (performance.now() - inicio));
        if (falta > 0) await new Promise((r) => setTimeout(r, falta));
        if (!vivo) return;
        setError(e instanceof Error && e.message ? e.message : t("recuperar.errGenerico"));
        setFase("error");
      })
      .finally(() => window.clearInterval(reloj));
    return () => { vivo = false; window.clearInterval(reloj); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, intento]);

  const cerrar = () => { if (fase !== "enviando") onClose(); };
  const n = facturas?.length ?? 0;
  const enviadas = grupos.reduce((s, g) => s + g.facturas.length, 0) || n;

  return (
    <Modal open={open} onClose={cerrar} maxWidth={480}>
      <div className={styles.wrap} aria-live="polite">
        {/* ── Escena: documento → arco → servidor ── */}
        <div className={`${styles.scene} ${fase === "exito" ? styles.sceneOk : ""} ${fase === "error" ? styles.sceneError : ""}`} aria-hidden="true">
          <svg viewBox="0 0 360 170" className={styles.svg}>
            <defs>
              <linearGradient id="dianArc" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="var(--accent)" stopOpacity=".25" />
                <stop offset=".5" stopColor="var(--accent)" />
                <stop offset="1" stopColor="var(--accent)" stopOpacity=".25" />
              </linearGradient>
              <path id="dianRuta" d="M70 92 Q180 -18 290 92" />
            </defs>

            {/* Arco: base tenue + trazo que corre */}
            <path d="M70 92 Q180 -18 290 92" className={styles.arcBase} />
            <path d="M70 92 Q180 -18 290 92" className={styles.arcFlow} stroke="url(#dianArc)" />

            {/* Hojas que viajan por el arco */}
            {fase === "enviando" && !reduce && [0, 0.55, 1.1].map((delay) => (
              <g key={delay} className={styles.packet}>
                <g transform="translate(-9 -11)">
                  <rect width="18" height="22" rx="3.5" className={styles.packetDoc} />
                  <path d="M4.5 7h9M4.5 11h9M4.5 15h5.5" className={styles.packetLines} />
                </g>
                <animateMotion dur="1.65s" begin={`${delay}s`} repeatCount="indefinite" rotate="auto" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines=".45 0 .25 1">
                  <mpath href="#dianRuta" />
                </animateMotion>
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.12;.85;1" dur="1.65s" begin={`${delay}s`} repeatCount="indefinite" />
              </g>
            ))}

            {/* Documento */}
            <g className={styles.docGroup}>
              <rect x="38" y="78" width="64" height="80" rx="11" className={styles.docCard} />
              <path d="M58 92h20l8 8v38a4 4 0 0 1-4 4H58a4 4 0 0 1-4-4V96a4 4 0 0 1 4-4z" className={styles.docSheet} />
              <path d="M78 92v8h8" className={styles.docSheet} />
              <path d="M61 112h17M61 120h17M61 128h11" className={styles.docLines} />
              {n > 1 && (
                <g>
                  <circle cx="98" cy="82" r="11" className={styles.badgeCircle} />
                  <text x="98" y="86" textAnchor="middle" className={styles.badgeText}>{n}</text>
                </g>
              )}
            </g>

            {/* Servidor DIAN */}
            <g className={styles.serverGroup}>
              <rect x="258" y="78" width="64" height="80" rx="11" className={styles.docCard} />
              {[0, 1, 2].map((i) => (
                <g key={i}>
                  <rect x="270" y={89 + i * 21} width="40" height="15" rx="4" className={styles.rack} />
                  <circle cx="278" cy={96.5 + i * 21} r="2.4" className={`${styles.led} ${styles[`led${i}`]}`} />
                  <path d={`M286 ${96.5 + i * 21}h16`} className={styles.rackLine} />
                </g>
              ))}
            </g>

            {/* Pulso de llegada sobre el servidor */}
            {fase === "enviando" && !reduce && <circle cx="290" cy="118" r="34" className={styles.pulse} />}
          </svg>

          {/* Resultado encima de la escena */}
          <AnimatePresence>
            {fase !== "enviando" && (
              <motion.div
                className={`${styles.result} ${fase === "error" ? styles.resultError : ""}`}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 320, damping: 18 }}
              >
                <svg viewBox="0 0 24 24">
                  {fase === "exito"
                    ? <path d="M6 12.5l4 4L18 8.5" className={styles.drawCheck} pathLength={1} />
                    : <path d="M8 8l8 8M16 8l-8 8" className={styles.drawCheck} pathLength={1} />}
                </svg>
                <span className={styles.ring} />
                <span className={`${styles.ring} ${styles.ring2}`} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className={styles.labels} aria-hidden="true">
          <span>{n === 1 ? facturas?.[0]?.id : `${n} ${t("dian.colFacturas").toLowerCase()}`}</span>
          <span>{t("dian.servidor")}</span>
        </div>

        {/* ── Texto según la fase ── */}
        <AnimatePresence mode="wait">
          {fase === "enviando" && (
            <motion.div key="env" className={styles.body} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <h3 className={styles.title}>{t("dian.modalEnviando")}</h3>
              <p className={styles.sub}>{t("dian.modalEnviandoSub", { n, total: fmtMoneda(total) })}</p>
              <ol className={styles.steps}>
                {PASOS.map((k, i) => (
                  <li key={k} className={i < paso ? styles.stepDone : i === paso ? styles.stepNow : styles.step}>
                    <span className={styles.stepDot}>
                      {i < paso
                        ? <svg viewBox="0 0 24 24"><path d="M6 12.5l4 4L18 8.5" /></svg>
                        : i === paso ? <span className={styles.spinner} /> : null}
                    </span>
                    {t(`dian.${k}`)}
                  </li>
                ))}
              </ol>
              <div className={styles.bar}><i style={{ width: `${Math.min(100, ((paso + 0.5) / PASOS.length) * 100)}%` }} /></div>
            </motion.div>
          )}
          {fase === "exito" && (
            <motion.div key="ok" className={styles.body} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.15 }}>
              <h3 className={styles.title}>{t("dian.exitoTitulo")}</h3>
              <p className={styles.sub}>
                {grupos.length > 1
                  ? t("dian.exitoSubVarios", { n: enviadas, g: grupos.length })
                  : t("dian.exitoSub", { n: enviadas, codigo: grupos[0]?.codigo ?? "—" })}
              </p>
              <p className={styles.total}>{fmtMoneda(grupos.reduce((s, g) => s + g.total, 0) || total)}</p>
              <div className={styles.actions}>
                <Button variant="ghost" onClick={onClose}>{t("dian.cerrar")}</Button>
                <Button onClick={onVerElectronicas}>{t("dian.verElectronicas")}</Button>
              </div>
            </motion.div>
          )}
          {fase === "error" && (
            <motion.div key="err" className={styles.body} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <h3 className={styles.title}>{t("dian.errorTitulo")}</h3>
              <p className={`${styles.sub} ${styles.errorText}`} role="alert">{error}</p>
              <div className={styles.actions}>
                <Button variant="ghost" onClick={onClose}>{t("dian.cerrar")}</Button>
                <Button onClick={() => setIntento((x) => x + 1)}>{t("dian.reintentar")}</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  );
}
