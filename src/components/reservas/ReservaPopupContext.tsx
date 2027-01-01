"use client";
/* ============================================================
   ReservaPopup — detalle de reserva con acciones
   (WhatsApp, Email, Imprimir). Se abre desde cualquier vista
   con useReservaPopup().open(id)
============================================================ */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Reserva } from "@/models";
import { ReservasController } from "@/controllers/ReservasController";
import { fmtFechaLarga, IMG_BASE_URL } from "@/constants";
import type { ApiCitaEnConflicto } from "@/api/types";
import { zonaHHmm } from "@/lib/timezone";
import { useI18n } from "@/i18n";
import { useRegion } from "@/context/RegionContext";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import ReagendarModal from "./ReagendarModal";
import CambiarProfesionalModal from "./CambiarProfesionalModal";
import ExtenderCitaModal from "./ExtenderCitaModal";
import Icon, { WhatsAppIcon } from "@/components/ui/Icon";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EASE_OUT, SPRING_SOFT } from "@/components/animations";
import styles from "./ReservaPopup.module.css";

interface ReservaPopupValue {
  /**
   * @param onCambio Se llama cuando desde el popup se cancela, reprograma,
   *   reasigna o extiende la cita, para que la vista recargue su listado.
   */
  open: (idOrReserva: string | Reserva, onCambio?: () => void) => Promise<void>;
  close: () => void;
}

const ReservaPopupContext = createContext<ReservaPopupValue>({
  open: async () => {},
  close: () => {},
});

export function ReservaPopupProvider({ children }: { children: React.ReactNode }) {
  const { t, locale } = useI18n();
  const { fmtMoneda } = useRegion();
  const { session } = useSession();
  const [reserva, setReserva] = useState<Reserva | null>(null);
  const reduce = useReducedMotion();
  const [loading, setLoading] = useState(false);
  const { toast, confirm } = useUi();
  const onCambioRef = useRef<(() => void) | null>(null);
  /* Acción de gestión abierta. El popup se cierra al abrirla para que el
     modal (o la confirmación) no quede por debajo de su overlay. */
  const [accion, setAccion] = useState<{
    tipo: "reprogramar" | "profesional" | "extender";
    reserva: Reserva;
    /** Solo "extender" desde un botón rápido que chocó con otra reserva */
    minutos?: number;
    conflicto?: { nuevaHoraFin: string; citas: ApiCitaEnConflicto[] };
  } | null>(null);
  /** Minutos que se están extendiendo desde un botón rápido (bloquea los demás) */
  const [extendiendoMin, setExtendiendoMin] = useState<number | null>(null);

  const open = useCallback(async (idOrReserva: string | Reserva, onCambio?: () => void) => {
    onCambioRef.current = onCambio ?? null;
    setLoading(true);
    try {
      let apiId: number;
      
      if (typeof idOrReserva === 'string') {
        apiId = parseInt(idOrReserva.replace('R-', ''), 10);
        console.log('[ReservaPopup] Opening appointment by ID:', idOrReserva, 'API ID:', apiId);
      } else {
        apiId = idOrReserva.apiId!;
        console.log('[ReservaPopup] Opening appointment with object, API ID:', apiId);
      }
      
      const { AppointmentsApi, ServicesApi, AuthApi, PaymentsApi } = await import("@/api/modules");
      const { mapAppointment } = await import("@/api/mappers");
      
      // Get service names for current language
      const services = await ServicesApi.findAll(locale).catch(() => []);
      const serviceNames = new Map(services.map((s: any) => [s.id, s.name]));
      /* Precio de la primera tarifa: suple el pago cuando GET /payments no
         responde (plan Free), que si no dejaba el precio a 0 */
      const preciosCatalogo = new Map<number, number>(
        services
          .filter((s: any) => s.prices?.length)
          .map((s: any) => [s.id, Number(s.prices[0].amount)] as [number, number])
      );

      const apiReserva = await AppointmentsApi.findOne(apiId);
      console.log('[ReservaPopup] API Response:', apiReserva);
      console.log('[ReservaPopup] User data:', apiReserva.user);
      console.log('[ReservaPopup] Payment data:', apiReserva.Payment);
      
      // Fetch payment separately since it's not included
      let payment = apiReserva.Payment;
      if (!payment) {
        try {
          const payments = await PaymentsApi.findAll();
          payment = payments.find(p => p.appointmentId === apiId);
          console.log('[ReservaPopup] Fetched payment separately:', payment);
        } catch (e) {
          console.warn('[ReservaPopup] Could not fetch payment:', e);
        }
      }
      
      // Fetch user data separately to get phone and name
      let userWithPhone = apiReserva.user;
      if (apiReserva.user && (!apiReserva.user.UserData?.phone || !apiReserva.user.UserData?.name)) {
        try {
          const users = await AuthApi.findAllUsers();
          const fullUser = users.find(u => u.id === apiReserva.user?.id);
          if (fullUser?.UserData) {
            userWithPhone = { 
              ...apiReserva.user, 
              UserData: { 
                ...apiReserva.user.UserData, 
                phone: fullUser.UserData.phone || apiReserva.user.UserData?.phone || "",
                name: fullUser.UserData.name || apiReserva.user.UserData?.name || ""
              } as any
            };
            console.log('[ReservaPopup] Fetched user data separately:', fullUser.UserData);
          }
        } catch (e) {
          console.warn('[ReservaPopup] Could not fetch user data:', e);
        }
      }
      
      // Merge the fetched data
      const enhancedReserva = {
        ...apiReserva,
        Payment: payment,
        user: userWithPhone
      };
      
      const mapped = mapAppointment(enhancedReserva, serviceNames, preciosCatalogo);
      console.log('[ReservaPopup] Mapped reservation:', mapped);
      
      setReserva(mapped);
    } catch (error) {
      console.error('[ReservaPopup] Error fetching appointment:', error);
      // Fallback to cache if API fails
      if (typeof idOrReserva === 'string') {
        const r = ReservasController.getById(idOrReserva);
        if (r) {
          console.log('[ReservaPopup] Using cache fallback:', r);
          setReserva(r);
        }
      } else {
        console.log('[ReservaPopup] Using passed object as fallback:', idOrReserva);
        setReserva(idOrReserva);
      }
    } finally {
      setLoading(false);
    }
  }, [locale]);

  const close = useCallback(() => setReserva(null), []);

  useEffect(() => {
    if (!reserva) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [reserva, close]);

  /* Nombres resueltos por los includes de Prisma (sede, profesional) */
  const sedeNombre = reserva?.sedeName || "";
  const espNombre = reserva?.empleadoName || "—";

  const onWhatsApp = () => {
    console.log('[ReservaPopup] WhatsApp button clicked');
    if (!reserva) return;
    const tel = (reserva.telefono || "").replace(/\D/g, "");
    console.log('[ReservaPopup] Phone number:', tel);
    if (!tel) {
      console.warn('[ReservaPopup] No phone number available');
      return;
    }
    const msg = encodeURIComponent(
      t("popup.waMessage", {
        cliente: reserva.cliente,
        sede: sedeNombre,
        servicio: reserva.servicio,
        fecha: fmtFechaLarga(reserva.fecha),
        hora: reserva.hora,
        precio: fmtMoneda(reserva.precio),
      })
    );
    const url = `https://wa.me/${tel}?text=${msg}`;
    console.log('[ReservaPopup] Opening WhatsApp:', url);
    window.open(url, "_blank");
  };

  /**
   * Abre el cliente de correo del usuario con el recibo prellenado
   * (mailto:) — no hay endpoint en el backend para enviar el correo
   * desde el servidor, así que se arma acá igual que el mensaje de
   * WhatsApp, pero al correo del cliente (reserva.email).
   */
  const onEmail = () => {
    console.log('[ReservaPopup] Email button clicked');
    if (!reserva) return;
    if (!reserva.email) {
      console.warn('[ReservaPopup] No email available');
      return;
    }
    const asunto = encodeURIComponent(t("popup.emailSubject", { sede: sedeNombre }));
    const cuerpo = encodeURIComponent(
      t("popup.emailMessage", {
        cliente: reserva.cliente,
        sede: sedeNombre,
        servicio: reserva.servicio,
        fecha: fmtFechaLarga(reserva.fecha),
        hora: reserva.hora,
        precio: fmtMoneda(reserva.precio),
      })
    );
    const url = `mailto:${reserva.email}?subject=${asunto}&body=${cuerpo}`;
    console.log('[ReservaPopup] Opening mail client:', url);
    window.location.href = url;
  };

  const onPrint = async () => {
    console.log('[ReservaPopup] Print button clicked - START');
    console.log('[ReservaPopup] Reserva data:', reserva);
    if (!reserva) {
      console.log('[ReservaPopup] No reserva data, returning');
      return;
    }

    try {
      console.log('[ReservaPopup] Importing jsPDF...');
      const jsPDF = (await import("jspdf")).default;
      console.log('[ReservaPopup] jsPDF imported successfully');
      const doc = new jsPDF();
      console.log('[ReservaPopup] jsPDF document created');
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      let y = 20;

      // Header
      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text(`BookMy · ${session?.negocioName || ""}`, 20, y);
      y += 12;

      // Title
      doc.setFontSize(22);
      doc.text(t("popup.sheetTitle", { id: reserva.id }), 20, y);
      y += 20;

      // Grid layout
      const fields = [
        { label: t("common.service"), value: reserva.servicio },
        { label: t("common.state"), value: t(`estados.${reserva.estado}`) },
        { label: t("common.client"), value: reserva.cliente },
        { label: t("common.phone"), value: reserva.telefono || "—" },
        { label: t("common.email"), value: reserva.email || "—" },
        { label: t("common.price"), value: fmtMoneda(reserva.precio) },
        { label: t("common.date"), value: fmtFechaLarga(reserva.fecha) },
        { label: t("common.time"), value: reserva.hora || "—" },
        { label: t("common.duration"), value: `${reserva.duracion} min` },
        { label: t("common.branch"), value: sedeNombre || "—" },
        { label: t("common.specialist"), value: espNombre },
      ];

      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");
      
      fields.forEach((field, index) => {
        const col = index % 2 === 0 ? 20 : pageWidth / 2 + 10;
        const rowY = y + Math.floor(index / 2) * 12;
        
        doc.setFont("helvetica", "bold");
        doc.setTextColor(100);
        doc.text(field.label, col, rowY);
        
        doc.setFont("helvetica", "normal");
        doc.setTextColor(0);
        doc.text(field.value, col + 50, rowY);
      });

      y += Math.ceil(fields.length / 2) * 12 + 15;

      // Notes
      if (reserva.notas) {
        doc.setFont("helvetica", "bold");
        doc.setTextColor(0);
        doc.text(`${t("common.notes")}:`, 20, y);
        y += 8;
        doc.setFont("helvetica", "normal");
        doc.setTextColor(60);
        const splitNotes = doc.splitTextToSize(reserva.notas, pageWidth - 40);
        doc.text(splitNotes, 20, y);
        y += splitNotes.length * 6 + 15;
      }

      // Footer
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(t("popup.printedAt", { fecha: new Date().toLocaleString() }) + " · BookMy", 20, pageHeight - 15);

      // Save PDF
      const fileName = `reserva-${reserva.id}.pdf`;
      console.log('[ReservaPopup] Saving PDF as:', fileName);
      doc.save(fileName);
      console.log('[ReservaPopup] PDF saved successfully:', fileName);
    } catch (error) {
      console.error('[ReservaPopup] Error generating PDF:', error);
    }
  };

  /* ── Gestión de la cita: reprogramar, cambiar profesional, cancelar ── */
  const gestionable =
    !!reserva && reserva.apiId != null &&
    (reserva.estado === "pendiente" || reserva.estado === "confirmada");
  const enCurso = !!reserva && ReservasController.puedeExtender(reserva);
  const avisarCambio = () => onCambioRef.current?.();

  const abrirAccion = (tipo: "reprogramar" | "profesional" | "extender") => {
    if (!reserva) return;
    setAccion({ tipo, reserva });
    setReserva(null);
  };

  /* Un toque = extensión aplicada. Solo si choca con otra reserva se abre
     el modal, ya directamente en la pantalla de resolver el conflicto. */
  const extenderRapido = async (minutos: number) => {
    if (!reserva) return;
    const r = reserva;
    setExtendiendoMin(minutos);
    try {
      const res = await ReservasController.extender(r, minutos);
      if (res.status === "EXTENDED") {
        toast(
          t("extender.extendida", { n: minutos, inicio: res.extension.hora, fin: res.extension.horaFin || "—" }),
          "success",
        );
        /* El detalle se queda abierto y muestra ya el tiempo extra */
        setReserva({ ...r, minutosExtendidos: (r.minutosExtendidos ?? 0) + minutos });
        avisarCambio();
      } else {
        setAccion({
          tipo: "extender", reserva: r, minutos,
          conflicto: { nuevaHoraFin: res.nuevaHoraFin, citas: res.citasEnConflicto },
        });
        setReserva(null);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : t("extender.error"), "error");
    } finally {
      setExtendiendoMin(null);
    }
  };

  const cancelarCita = () => {
    if (!reserva) return;
    const r = reserva;
    setReserva(null);
    confirm({
      title: t("popup.cancelarTitle"),
      message: t("popup.cancelarMsg", { cliente: r.cliente, fecha: fmtFechaLarga(r.fecha), hora: r.hora }),
      confirmLabel: t("popup.cancelarConfirm"),
      onConfirm: async () => {
        try {
          /* Usa PATCH /appointments/:id/cancel: libera la franja y avisa al cliente */
          await ReservasController.cambiarEstado(r, "cancelado");
          toast(t("popup.cancelada"), "success");
          avisarCambio();
        } catch (e) {
          toast(e instanceof Error ? e.message : t("common.error"), "error");
        }
      },
    });
  };

  return (
    <ReservaPopupContext.Provider value={{ open, close }}>
      {children}

      <AnimatePresence>
        {reserva && (
        <motion.div
          className={styles.overlay}
          onClick={(e) => { if (e.target === e.currentTarget) close(); }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={EASE_OUT}
        >
          <motion.div
            className={styles.popup}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            transition={reduce ? EASE_OUT : SPRING_SOFT}
          >
            {loading && (
              <div style={{ 
                position: 'absolute', 
                inset: 0, 
                background: 'rgba(255,255,255,0.8)', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                borderRadius: 'inherit',
                zIndex: 10,
                pointerEvents: 'none'
              }}>
                <span style={{ color: 'var(--teal-500)', fontWeight: 600 }}>Cargando...</span>
              </div>
            )}
            <div className={`${styles.header} ${styles[reserva.estado]}`}>
              <div className={styles.headerRow}>
                <div>
                  <div className={styles.headerSede}>{sedeNombre || "—"}</div>
                  <div className={styles.service}>{reserva.servicio}</div>
                  <div className={styles.badges}>
                    <span className={styles.badge}>{t(`estados.${reserva.estado}`)}</span>
                    {reserva.extensionDeId != null && (
                      <span className={styles.badge}>
                        <Icon name="clock" width={13} height={13} />
                        {t("popup.chipExtension", { id: `R-${reserva.extensionDeId}` })}
                      </span>
                    )}
                    {!!reserva.minutosExtendidos && (
                      <span className={styles.badge}>
                        <Icon name="clock" width={13} height={13} />
                        {t("popup.chipExtendida", { n: reserva.minutosExtendidos })}
                      </span>
                    )}
                  </div>
                </div>
                <button className={styles.close} onClick={close} aria-label={t("popup.close")}>
                  <Icon name="close" strokeWidth={2.2} width={16} height={16} />
                </button>
              </div>
            </div>

            <div className={styles.body}>
              <div className={styles.grid}>
                <div className={styles.field}>
                  <label>{t("common.client")}</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {reserva.clienteFoto && (
                      <img 
                        src={`${IMG_BASE_URL}${reserva.clienteFoto}`} 
                        alt=""
                        style={{ 
                          width: '40px', 
                          height: '40px', 
                          borderRadius: '50%',
                          objectFit: 'cover'
                        }} 
                      />
                    )}
                    <span>{reserva.cliente || "—"}</span>
                  </div>
                </div>
                <div className={styles.field}><label>{t("common.phone")}</label><span>{reserva.telefono || "—"}</span></div>
                <div className={styles.field}><label>{t("common.email")}</label><span style={{ wordBreak: "break-all" }}>{reserva.email || "—"}</span></div>
                <div className={styles.field}><label>{t("common.price")}</label><span className={styles.price}>{fmtMoneda(reserva.precio)}</span></div>
                <div className={styles.field}><label>{t("common.date")}</label><span>{fmtFechaLarga(reserva.fecha)}</span></div>
                <div className={styles.field}><label>{t("common.time")}</label><span>{reserva.hora || "—"}{reserva.horaFin ? ` – ${reserva.horaFin}` : ""}</span></div>
                <div className={styles.field}><label>{t("common.duration")}</label><span>{reserva.duracion} min</span></div>
                {/* Solo si hubo extensión: si no, no se muestra nada */}
                {!!reserva.minutosExtendidos && (
                  <div className={`${styles.field} ${styles.fieldExtra}`}>
                    <label>{t("popup.tiempoExtra")}</label>
                    <span>
                      +{reserva.minutosExtendidos} min
                      {reserva.horaFin && reserva.finISO
                        ? ` · ${reserva.horaFin} – ${zonaHHmm(new Date(Date.parse(reserva.finISO) + reserva.minutosExtendidos * 60000))}`
                        : ""}
                      {reserva.precio > 0
                        ? ` · ${fmtMoneda(ReservasController.importeExtension(reserva, reserva.minutosExtendidos))}`
                        : ""}
                    </span>
                  </div>
                )}
                {reserva.extensionDeId != null && (
                  <div className={`${styles.field} ${styles.fieldExtra}`}>
                    <label>{t("popup.tiempoExtra")}</label>
                    <span>{t("popup.chipExtension", { id: `R-${reserva.extensionDeId}` })}</span>
                  </div>
                )}
                <div className={styles.field}><label>{t("common.branch")}</label><span>{sedeNombre || "—"}</span></div>
                <div className={styles.field}><label>{t("common.specialist")}</label><span>{espNombre}</span></div>
                {reserva.metodoPago && (
                  <div className={styles.field}>
                    <label>{t("reservas.paymentMethod")}</label>
                    <span>{t(`reservas.pay.${reserva.metodoPago}`)}</span>
                  </div>
                )}
              </div>
              <div className={styles.notes}>{reserva.notas || t("popup.noNotes")}</div>
            </div>

            {gestionable && (
              <div className={styles.gestion}>
                {enCurso && (
                  <div className={styles.extRow}>
                    <span className={styles.extLabel}>
                      <Icon name="clock" width={16} height={16} />
                      {t("extender.boton")}
                    </span>
                    <div className={styles.extChips}>
                      {ReservasController.opcionesMinutos(reserva.duracion).map((m) => (
                        <button
                          key={m}
                          className={styles.extChip}
                          disabled={extendiendoMin !== null}
                          onClick={() => void extenderRapido(m)}
                        >
                          <b>{extendiendoMin === m ? t("extender.aplicando") : `+${m} min`}</b>
                          {reserva.precio > 0 && (
                            <small>{fmtMoneda(ReservasController.importeExtension(reserva, m))}</small>
                          )}
                        </button>
                      ))}
                      <button
                        className={styles.extChip}
                        disabled={extendiendoMin !== null}
                        onClick={() => abrirAccion("extender")}
                      >
                        <b>{t("extender.otro")}</b>
                      </button>
                    </div>
                  </div>
                )}
                <button className={styles.gestionBtn} onClick={() => abrirAccion("reprogramar")}>
                  <Icon name="calendar" width={18} height={18} />
                  {t("popup.reprogramar")}
                </button>
                <button className={styles.gestionBtn} onClick={() => abrirAccion("profesional")}>
                  <Icon name="users" width={18} height={18} />
                  {t("popup.cambiarProfesional")}
                </button>
                <button className={`${styles.gestionBtn} ${styles.gestionPeligro}`} onClick={cancelarCita}>
                  <Icon name="circle-x" width={18} height={18} />
                  {t("popup.cancelarCita")}
                </button>
              </div>
            )}

            <div className={styles.actions}>
              <button className={`${styles.actionBtn} ${styles.whatsapp}`} onClick={onWhatsApp}>
                <WhatsAppIcon width={22} height={22} />
                WhatsApp
              </button>
              <button className={`${styles.actionBtn} ${styles.email}`} onClick={onEmail}>
                <Icon name="mail" width={22} height={22} />
                {t("popup.email")}
              </button>
              <button className={`${styles.actionBtn} ${styles.print}`} onClick={onPrint}>
                <Icon name="printer" width={22} height={22} />
                {t("popup.print")}
              </button>
            </div>
          </motion.div>
        </motion.div>
        )}
      </AnimatePresence>

      <ReagendarModal
        reserva={accion?.tipo === "reprogramar" ? accion.reserva : null}
        onClose={() => setAccion(null)}
        onReagendada={avisarCambio}
      />
      <CambiarProfesionalModal
        reserva={accion?.tipo === "profesional" ? accion.reserva : null}
        onClose={() => setAccion(null)}
        onReasignada={avisarCambio}
      />
      <ExtenderCitaModal
        reserva={accion?.tipo === "extender" ? accion.reserva : null}
        minutosIniciales={accion?.minutos}
        conflictoInicial={accion?.conflicto}
        onClose={() => setAccion(null)}
        onCambios={avisarCambio}
      />
    </ReservaPopupContext.Provider>
  );
}

export const useReservaPopup = () => useContext(ReservaPopupContext);
