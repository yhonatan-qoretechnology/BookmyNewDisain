/* ============================================================
   API · Mapeadores backend ⇄ modelos del panel
   ------------------------------------------------------------
   ⚙️ MAPEO DE ROLES (enum Role de schema.prisma → rol del panel)
     SUPER_ADMIN  → superadmin  (control total de la plataforma)
     COMPANY_ADMIN→ owner       (dueño de negocio / empresa)
     BRANCH_ADMIN → admin       (usuario sede)
     EMPLOYEE     → employee    (usuario empleado)
     CLIENT       → sin acceso al panel (usa la app de clientes)
============================================================ */
import type { EstadoPlan, MetodoPago, Reserva, Rol, Session } from "@/models";
import type { ConfigPais } from "@/config/paises";
import { zonaHHmm, zonaYmd } from "@/lib/timezone";
import type { ApiAppointment, ApiAppointmentStatus, ApiRole, ApiUser } from "./types";

export const ROLE_MAP: Record<ApiRole, Rol | null> = {
  SUPER_ADMIN: "superadmin",
  COMPANY_ADMIN: "owner",
  BRANCH_ADMIN: "admin",
  EMPLOYEE: "employee",
  CLIENT: null,
};

/** Estados de cita del backend → estados/badges del panel */
export const APPT_ESTADO_MAP: Record<ApiAppointmentStatus, Reserva["estado"]> = {
  PENDING: "pendiente",
  CONFIRMED: "confirmada",
  COMPLETED: "atendida",
  CANCELLED: "cancelado",
  NO_SHOW: "noShow",
};

/** El inverso, para mandar al backend lo que el panel muestra. */
export const ESTADO_APPT_MAP: Record<Reserva["estado"], ApiAppointmentStatus> = {
  pendiente: "PENDING",
  confirmada: "CONFIRMED",
  atendida: "COMPLETED",
  cancelado: "CANCELLED",
  noShow: "NO_SHOW",
};

export function mapUserToSession(
  u: ApiUser,
  opts: { negocioName?: string; sedeName?: string; plan?: EstadoPlan | null; pais?: ConfigPais | null }
): Session | null {
  const role = ROLE_MAP[u.role];
  if (!role) return null; // CLIENT no entra al panel
  return {
    id: String(u.id),
    /* Nombre visible. Un empleado no tiene ni AdminProfile ni UserData:
       su nombre vive en la ficha de profesional, y sin esto el panel
       saludaba con el correo sintetico (marcoruiz@empresa.com). */
    name:
      [u.AdminProfile?.firstName, u.AdminProfile?.lastName].filter(Boolean).join(" ").trim() ||
      u.UserData?.name ||
      u.profesionales?.nombre ||
      u.email,
    role,
    email: u.email,
    negocioId: u.AdminProfile?.empresaId != null ? String(u.AdminProfile.empresaId) : "",
    negocioName: opts.negocioName || "",
    sedeId: u.AdminProfile?.sedeId != null ? String(u.AdminProfile.sedeId) : null,
    sedeName: opts.sedeName || null,
    especialidad: null,
    foto: u.fotoPerfil || u.AdminProfile?.photoUrl || u.profesionales?.imagen || null,
    /* Se completa aparte para EMPLOYEE (AuthController.login), a partir
       del profesionalId que trae el JWT — un employee no tiene AdminProfile. */
    profesionalId: null,
    /* ⚙️ PARÁMETRO DE BD: user_data.idioma viaja del login a la
       sesión; el I18nProvider lo aplica automáticamente. */
    idioma: u.UserData?.idioma?.slice(0, 2).toLowerCase() || "es",
    /* Plan del negocio: de él dependen los módulos visibles. */
    plan: opts.plan ?? null,
    /* País del NEGOCIO, el de su empresa — no `u.UserData.country`, que
       es dónde vive la persona y puede no ser el del negocio. De aquí
       salen la moneda, la zona horaria y las etiquetas del panel.
       Si el login no lo pasa, RegionContext lo resuelve preguntando por
       la empresa y lo deja en la sesión; mientras tanto, España. */
    pais: opts.pais ?? null,
  };
}

/**
 * Hora que ve el usuario, en Europe/Madrid.
 * El backend guarda instantes UTC pero valida en hora de Madrid: una
 * cita almacenada como 08:00Z es, en la sede, la de las 10:00. Antes
 * aquí se leía getUTCHours(), y el panel mostraba todas las citas dos
 * horas antes de su hora real.
 */
const hhmm = (iso: string): string => zonaHHmm(new Date(iso));

/** Día al que pertenece la cita en Madrid (no el de UTC). */
const diaMadrid = (iso: string): string => zonaYmd(new Date(iso));

/**
 * Convierte un Appointment del backend al modelo del panel.
 * `GET /appointments` incluye sede/profesional/user pero el servicio
 * llega sin traducciones (`service: true`), por eso se acepta un mapa
 * `serviceNames` construido con `GET /services?language=`.
 * @param a Cita cruda del API.
 * @param serviceNames Mapa id→nombre traducido del servicio.
 * @param preciosCatalogo Mapa id→precio de la primera tarifa del servicio,
 *   para cuando la cita llega sin pago (GET /payments es solo de Pro).
 */
export function mapAppointment(
  a: ApiAppointment,
  serviceNames?: Map<number, string>,
  preciosCatalogo?: Map<number, number>,
): Reserva {
  const metodo: MetodoPago | undefined =
    a.Payment?.method === "CARD" ? "tarjeta"
    : a.Payment?.method === "CASH" ? "efectivo"
    : a.Payment?.method === "WISE" ? "transferencia"
    : undefined;
  return {
    id: `R-${a.id}`,
    apiId: a.id,
    servicio:
      serviceNames?.get(a.serviceId) ||
      a.service?.translations?.[0]?.name ||
      (a.service as { name?: string })?.name ||
      `#${a.serviceId}`,
    cliente: a.user?.UserData?.name || a.user?.email || `#${a.userId}`,
    servicioId: a.serviceId,
    clienteId: a.userId,
    telefono: a.user?.UserData?.phone || "—",
    email: a.user?.email || "—",
    clienteFoto: a.user?.fotoPerfil || null,
    /* La fecha se deriva de horaInicio en hora de Madrid: el campo
       `fecha` del backend es medianoche UTC y puede caer en el día
       anterior para las citas de primera hora. */
    fecha: a.horaInicio ? diaMadrid(a.horaInicio) : (a.fecha || "").slice(0, 10),
    hora: a.horaInicio ? hhmm(a.horaInicio) : "—",
    horaFin: a.horaFin ? hhmm(a.horaFin) : undefined,
    inicioISO: a.horaInicio || undefined,
    finISO: a.horaFin || undefined,
    extensionDeId: a.extensionDeId ?? undefined,
    minutosExtendidos:
      (a.extensiones || [])
        .filter((e) => e.estado !== "CANCELLED")
        .reduce((total, e) => total + e.duracion, 0) || undefined,
    /* Sin el pago (en Free GET /payments no responde), el de la primera
       tarifa del servicio, que es la que cobra el asistente al reservar.
       Las extensiones no: se cobran en proporción a sus minutos. */
    precio:
      a.Payment?.totalAmount ??
      (a.extensionDeId == null ? preciosCatalogo?.get(a.serviceId) : undefined) ??
      0,
    estado: APPT_ESTADO_MAP[a.estado] ?? "pendiente",
    sedeId: String(a.sedeId),
    empleadoId: String(a.profesionalId),
    duracion: a.duracion ?? 30,
    sedeName: a.sede?.nombre,
    sedeImagenes: a.sede?.imagenes,
    empleadoName: a.profesional?.nombre,
    notas: a.notas || "",
    observacionEspera: a.observacionEspera ?? null,
    metodoPago: metodo,
  };
}
