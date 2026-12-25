/* ============================================================
   API · Tipos espejo de prisma/schema.prisma del backend
   (solo los campos que consume este panel)
============================================================ */

/* El catálogo de países llega ya con la forma que consume el panel, así
   que el tipo se define una sola vez en config/paises.ts y aquí solo se
   le pone su nombre de API. */
import type { ConfigPais } from "@/config/paises";

/* Enums de la BD (schema.prisma) */
export type ApiRole = "SUPER_ADMIN" | "COMPANY_ADMIN" | "BRANCH_ADMIN" | "EMPLOYEE" | "CLIENT";
export type ApiAppointmentStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
export type ApiPaymentMethod = "CARD" | "CASH" | "WISE";
export type ApiPaymentStatus = "PENDING" | "RESERVED" | "PAID" | "FAILED" | "CANCELLED" | "REFUNDED" | "DISPUTED";
export type ApiResenaState = "PENDIENTE" | "APROBADA" | "RECHAZADA";

export interface ApiUserData {
  id: number;
  name: string;
  phone: string;
  /** ⚙️ PARÁMETRO DE IDIOMA — columna user_data.idioma de la BD */
  idioma: string;
  gender?: string;
  birthdate?: string | null;
  country?: { id: number; name: string; isoCode: string };
}

export interface ApiAdminProfile {
  id: number;
  firstName: string;
  lastName: string;
  phone?: string | null;
  photoUrl?: string | null;
  empresaId: number | null;
  sedeId: number | null;
}

export interface ApiUser {
  id: number;
  email: string;
  role: ApiRole;
  state?: "enabled" | "disabled" | "blocked";
  fotoPerfil?: string | null;
  UserData?: ApiUserData | null;
  /** Ficha de profesional: la trae el login de un EMPLOYEE, que no tiene
      ni UserData ni AdminProfile. De aquí sale su nombre visible. */
  profesionales?: { id: number; nombre: string; imagen?: string | null } | null;
  AdminProfile?: ApiAdminProfile | null;
}

/** POST /auth/login → { user, token } o { error } */
export interface LoginResponse {
  user?: ApiUser;
  token?: string;
  error?: string;
}

/**
 * Respuesta de POST /admin/companies/:empresaId/admins y
 * POST /admin/branches/:sedeId/admins (AdminManagementController).
 */
export interface ApiAdminCreateResponse {
  message?: string;
  user: ApiUser;
}

/**
 * DTO de POST /auth/register. Se usa para dar acceso al panel a un
 * empleado (`role: "EMPLOYEE"`), además del alta de clientes finales.
 * ⚠️ PUNTO DE AJUSTE: si el CreateUserDto del backend nombra los campos
 * de otra forma (p. ej. `nombre`/`telefono`), cámbialos aquí.
 */
/** POST /contacto — formularios públicos de bookmy.es. */
export interface ContactoDto {
  origen: "contacto" | "solicitud";
  nombre: string;
  correo: string;
  telefono?: string;
  motivo?: string;
  mensaje?: string;
  plan?: string;
  pais?: string;
  tipoEmpresa?: string;
  /** Trampa para bots (campo oculto) */
  honey?: string;
}

/** POST /clients — alta manual de un cliente desde el panel. */
export interface CreateClientDto {
  name: string;
  email: string;
  phone: string;
  password: string;
  gender?: string;
  idioma: string;
  countryId: number;
  /** YYYY-MM-DD */
  birthdate?: string;
  /** Hijos y fechas especiales (para campañas) */
  hijos?: number;
  fechasEspeciales?: string[];
  hijosDetalle?: { nombre: string; fechaNacimiento?: string; genero?: string }[];
  /** Solo superadmin: negocio al que se vincula */
  empresaId?: number;
}

export interface RegisterUserDto {
  email: string;
  password: string;
  name?: string;
  phone?: string;
  role?: ApiRole;
  idioma?: string;
}

/**
 * GET /paises — público (sin sesión), porque el alta de un negocio
 * elige país antes de que exista la cuenta. El backend devuelve ya
 * todo lo que el panel necesita, así que es el mismo contrato que
 * ConfigPais y no hay nada que adaptar.
 */
export type ApiPais = ConfigPais;

export interface ApiEmpresa {
  id: number;
  nombre: string;
  /** Color del panel elegido por el negocio (migración 20261118120000) */
  temaPanel?: { color?: string } | null;
  telefono?: string | null;
  email?: string | null;
  nit?: string | null;
  logo?: string | null;
  /** Portada (banner_url); requiere la migración 20261111120000 */
  banner?: string | null;
  descripcion?: string | null;
  descripcionLarga?: string | null;
  webUrl?: string | null;
  facebookUrl?: string | null;
  instagramUrl?: string | null;
  tiktokUrl?: string | null;
  /** Plan contratado (FREE/PRO) y estado de la prueba. */
  plan?: "FREE" | "PRO";
  trialEndsAt?: string | null;
  trialUsed?: boolean;
  /** Bookmy Platino: interruptor y fin opcional (ver PlanService del backend). */
  platino?: boolean;
  platinoHasta?: string | null;
  /** Estado de la verificación de identidad; null si nunca envió nada. */
  kyc?: { estado: ApiKycEstado; enviadoEn: string | null; motivoRechazo: string | null } | null;
  /** Bloqueo del superadmin: sus admins no pueden entrar ni recibir reservas. */
  bloqueada?: boolean;
  bloqueadaEn?: string | null;
  bloqueadaMotivo?: string | null;
  /* País del negocio: se elige en el alta y no cambia. De él salen la
     moneda, la zona horaria y las etiquetas de todo el panel.
     Según lo que incluya la consulta llega el país anidado, solo su id
     o ninguno de los dos (empresas dadas de alta antes de vender en
     Colombia), así que el panel contempla los tres casos. */
  /* El backend los llama `country` y `countryId`, como el campo de Prisma.
     Se aceptan tambien en castellano por si alguna respuesta vieja los
     trae asi: lo que importa es no quedarse sin pais y caer en euros. */
  countryId?: number | null;
  country?: ApiPais | null;
  paisId?: number | null;
  pais?: ApiPais | null;
}

/* ── Verificación de identidad del negocio (KYC) ───────────
   Revisión manual del superadmin. No bloquea nada: la empresa trabaja
   igual mientras espera; solo ve el aviso en su panel. */
export type ApiKycEstado = "PENDIENTE" | "EN_REVISION" | "APROBADA" | "RECHAZADA";

export interface ApiEmpresaKyc {
  empresaId: number;
  estado: ApiKycEstado;
  nifCif: string | null;
  documentoTipo: string | null;
  /** Número del documento del responsable: es el dato que de verdad lo
      identifica, porque el tipo solo dice de qué documento hablamos. */
  documentoNumero: string | null;
  /** Rutas relativas ("uploads/kyc/…"): se resuelven con fotoUrl() */
  documentoFrente: string | null;
  documentoDorso: string | null;
  selfie: string | null;
  justificante: string | null;
  enviadoEn: string | null;
  revisadoEn: string | null;
  motivoRechazo: string | null;
  /* Plazo para verificarse, que el backend cuenta desde el alta de la
     empresa. Son opcionales porque solo los calcula GET /empresas/:id/kyc:
     la cola del superadmin y las respuestas de aprobar/rechazar devuelven
     la fila a secas, así que ahí no llegan. */
  diasParaVerificar?: number;
  limiteVerificacion?: string;
  plazoVencido?: boolean;
}

/** GET /empresas/kyc/pendientes — cola de revisión del superadmin. */
export interface ApiKycPendiente extends ApiEmpresaKyc {
  empresa: { id: number; nombre: string; email: string | null; telefono: string | null };
}

/** GET /empresas/:id/plan — plan del negocio y estado de la prueba. */
export interface ApiEstadoPlan {
  plan: "FREE" | "PRO";
  planEfectivo: "FREE" | "PRO";
  trialEndsAt: string | null;
  enPrueba: boolean;
  diasDePrueba: number;
  pruebaCaducada: boolean;
  puedeProbar: boolean;
  /** Pro regalado por referidos */
  proGratisHasta?: string | null;
  diasProGratis?: number;
  mesesProCredito?: number;
  /** Membresía pagada online */
  proPagadoHasta?: string | null;
  diasProPagado?: number;
  /** Bookmy Platino: todo Pro y además Contabilidad */
  platino?: boolean;
  platinoHasta?: string | null;
}

/** POST /empresas/registro — alta de un negocio desde la web. */
export interface RegistroNegocioDto {
  /** Código de invitación de otro negocio (?ref= en crear cuenta) */
  codigoReferido?: string;
  empresaNombre: string;
  telefono: string;
  rubro?: string;
  sedeNombre: string;
  direccion: string;
  pais?: string;
  /** ISO-2 del país elegido en el alta. De él cuelgan la moneda, el
      impuesto y la zona horaria del negocio, y no se puede cambiar. */
  paisIso?: string;
  provincia?: string;
  /** Comunidad o departamento en corto: con eso saca el backend los
      festivos de la sede. */
  region?: string;
  municipio?: string;
  localidad?: string;
  latitud?: number;
  longitud?: number;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  countryId?: number;
  idioma?: string;
  plan: "free" | "pro";
  acepta: boolean;
}

export interface ApiSede {
  id: number;
  nombre: string;
  direccion: string;
  telefono?: string | null;
  provincia?: string | null;
  /** Municipio: decide las fiestas locales de su calendario. El campo
      `provincia` es el antiguo y en sedes viejas guarda la provincia. */
  municipio?: string | null;
  localidad?: string | null;
  imagenes?: string[];
  empresaId: number;
  profesionales?: ApiProfesional[];
  /* Geolocalización y horario (mapa de sedes del flujo de reservas) */
  latitud?: number | null;
  longitud?: number | null;
  /** Horario semanal { lunes: "10:00-19:00", domingo: "Cerrado", … } */
  horario?: Record<string, string> | null;
  diasCerrado?: string[];
}

/** Bloque `acceso` que trae GET /profesionales y GET /profesionales/:id
    desde el cambio de login de profesionales (rol EMPLOYEE). */
export interface ApiProfesionalAcceso {
  tieneAcceso: boolean;
  email: string | null;
}

export interface ApiProfesional {
  id: number;
  nombre: string;
  biografia?: string | null;
  imagen?: string | null;
  /** Ruta relativa del PDF/doc de la hoja de vida (fotoUrl() la resuelve igual que `imagen`). */
  hojaVidaUrl?: string | null;
  /** Baja: INCAPACIDAD | VACACIONES | RETIRO | OTRO (migración 20261114120000) */
  motivoInactivo?: string | null;
  comentarioInactivo?: string | null;
  soporteInactivoUrl?: string | null;
  inactivoDesde?: string | null;
  phone?: string;
  state?: string;
  sedeId: number;
  user_id?: number | null;
  acceso?: ApiProfesionalAcceso | null;
}

/** GET /profesionales/by-sede/:sedeId — profesional con los servicios que presta
    en esa sede. Ojo: aquí `imagen` ya llega como URL absoluta. */
export interface ApiProfesionalDeSede {
  id: number;
  nombre: string;
  imagen: string | null;
  telefono?: string | null;
  state?: string;
  sedeId: number;
  servicios: Array<{ id: number; nombre: string }>;
}

/** Respuesta de POST /profesionales: además del profesional creado,
    trae el correo de acceso que generó el backend (patrón
    nombre@empresa.com) — la contraseña no vuelve, solo se envió. */
export interface ApiProfesionalCreateResponse extends Omit<ApiProfesional, "acceso"> {
  acceso: { email: string; mensaje: string };
}

export interface ApiPrice {
  id: number;
  amount: number;
  duration: number;
  currency: string;
}

/** Servicio dentro de GET /profesionales/:id/detalle (ya traducido) */
export interface ApiServicioProfesional {
  id: number;
  nombre: string;
  descripcion?: string | null;
  categoria?: string | null;
  precios: ApiPrice[];
}

/** GET /profesionales/:id/detalle?lang= → profesional + sede + servicios */
export interface ApiProfesionalDetalle {
  id: number;
  nombre: string;
  biografia?: string | null;
  imagen?: string | null;
  telefono?: string | null;
  state?: string;
  sedeId: number;
  sede?: ApiSede;
  servicios?: ApiServicioProfesional[];
}

/** GET /services devuelve el shape mapeado por service.service.ts */
export interface ApiService {
  id: number;
  name: string;
  description?: string;
  prices: ApiPrice[];
  sedes?: Array<{ id: number; nombre: string }>;
  /** La categoría llega ya resuelta (`name`) o con sus traducciones,
      según cómo el backend serialice la relación. Se leen ambas formas. */
  category?: {
    id?: number;
    name?: string;
    translations?: Array<{ name: string; language?: string }>;
  } | null;
  categoryId?: number;
  /** Rutas relativas ("uploads/bookmy/services/12/abc.jpg"), se resuelven
      con fotoUrl() igual que las de sede. Presente en GET /services,
      GET /services/:id, /services/category/:id, /services/by-sede/:id
      y en las respuestas de create/update. */
  imagenes?: string[];
}

export interface ApiAppointment {
  id: number;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  duracion: number;
  estado: ApiAppointmentStatus;
  /** Nota del cliente que espera a ser atendido (PATCH :id/observacion-espera). */
  observacionEspera?: string | null;
  notas?: string | null;
  sedeId: number;
  serviceId: number;
  profesionalId: number;
  userId: number;
  sede?: Partial<ApiSede>;
  service?: { id: number; translations?: Array<{ name: string }> } & Partial<ApiService>;
  profesional?: { id: number; nombre: string };
  user?: Partial<ApiUser>;
  Payment?: ApiPayment | null;
  /** Si esta cita es la extensión de otra, el id de la original */
  extensionDeId?: number | null;
  /** Citas de extensión que cuelgan de esta (GET /appointments y /:id) */
  extensiones?: Array<{ id: number; duracion: number; estado: ApiAppointmentStatus }>;
}

/** Resumen de cita que arma el backend (buildAppointmentSummary). Horas en ISO UTC. */
export interface ApiAppointmentSummary {
  appointmentId: number;
  serviceId: number;
  serviceName: string | null;
  profesionalId: number;
  profesionalNombre: string | null;
  sedeId: number;
  sedeNombre: string | null;
  userId: number | null;
  userEmail: string | null;
  userNombre: string | null;
  userTelefono: string | null;
  estado: ApiAppointmentStatus;
  fecha: string | null;
  horaInicio: string | null;
  horaFin: string | null;
  duracion: number | null;
  notas: string | null;
}

/** Especialista libre que ofrece el mismo servicio en la misma sede. */
export interface ApiEspecialistaLibre {
  id: number;
  nombre: string;
  phone: string | null;
  imagen: string | null;
}

/** Hueco del mismo profesional ese día, con la misma duración. Ojo: el backend manda la
    hora de pared de Madrid con sufijo Z; ReservasController.extender la pasa a instantes reales. */
export interface ApiHuecoSugerido {
  horaInicio: string;
  horaFin: string;
}

/** Cita que choca con la extensión, con las tres salidas posibles. */
export interface ApiCitaEnConflicto {
  appointment: ApiAppointmentSummary;
  opciones: {
    reasignarEspecialista: { endpoint: string; especialistasDisponibles: ApiEspecialistaLibre[] };
    reprogramar: { endpoint: string; huecosSugeridosMismoDia: ApiHuecoSugerido[] };
    cancelar: { endpoint: string };
  };
}

/** Respuesta de PATCH /appointments/:id/extend */
export type ApiExtendResult =
  /** `extension` es la cita NUEVA que registra el tiempo extra */
  | { status: "EXTENDED"; appointment: ApiAppointment; extension: ApiAppointment }
  | {
      status: "CONFLICT";
      solicitud: { extraMinutes: number; nuevaHoraFin: string };
      mensaje: string;
      citasEnConflicto: ApiCitaEnConflicto[];
    };

export interface ApiPayment {
  id: number;
  appointmentId: number;
  method: ApiPaymentMethod;
  status: ApiPaymentStatus;
  totalAmount: number;
  createdAt?: string;
  user?: { id: number; email: string; fotoPerfil?: string | null; UserData?: { name?: string } | null };
  /** Con method WISE: datos de la transferencia (ver WiseService.cuentaReceptora). */
  bankResponse?: {
    method?: string;
    referencia?: string;
    monto?: number;
    moneda?: string;
    cuenta?: { iban: string; titular: string } | null;
  } | null;
}

/** Referencia a un servicio dentro de un pago (con o sin traducciones) */
export interface ApiPaymentServiceRef {
  id?: number;
  name?: string;
  /** «Otro servicio»: el concepto real va en appointment.notas */
  interno?: boolean;
  translations?: Array<{ name: string; language?: string }>;
}

/**
 * Fila de GET /payments/filter?userId=&sedeId= — más completa que
 * ApiPayment: incluye la tarjeta saneada, el servicio de la cita y el
 * rol del usuario. El backend no valida token/rol en este endpoint.
 */
export interface ApiPaymentFiltered {
  /** Adicionales de la factura (payment_items). */
  items?: ApiPaymentItem[];
  id: number;
  userId: number;
  totalAmount: number;
  paidAmount?: number;
  status?: ApiPaymentStatus;
  method?: ApiPaymentMethod;
  createdAt?: string;
  appointmentId?: number;
  /** TICKET (no va a la DIAN) | FACTURA — requiere la migración 20261114120000 */
  tipoDocumento?: "TICKET" | "FACTURA";
  numeroFactura?: number | null;
  facturadaEn?: string | null;
  /** Grupo con el que se envió a la DIAN (null = sin enviar) — migración 20261203120000 */
  envioDianId?: number | null;
  appointment?: {
    id?: number;
    sedeId?: number;
    notas?: string | null;
    service?: ApiPaymentServiceRef | null;
  } | null;
  service?: ApiPaymentServiceRef | null;
  card?: { brand?: string; last4?: string } | null;
  user?: {
    id: number;
    email: string;
    role?: ApiRole;
    fotoPerfil?: string | null;
    UserData?: { name?: string; phone?: string } | null;
  } | null;
}

export interface ApiResena {
  id: number;
  calificacion: number;
  comentario?: string | null;
  aprobado: boolean;
  estado: ApiResenaState;
  sedeId?: number | null;
  usuarioId: number;
  createdAt: string;
  usuario?: { id: number; email: string; fotoPerfil?: string | null; UserData?: { name?: string } | null };
  sede?: { id: number; nombre: string } | null;
}

/** GET /notifications, PATCH /notifications/:id/read (notification.service.ts) */
export interface ApiNotification {
  id: number;
  userId: number;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  read: boolean;
  createdAt: string;
  readAt: string | null;
}

export interface ApiNotificationsListResponse {
  items: ApiNotification[];
  unreadCount: number;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

/** DTO exacto de POST /appointments (create-appointment.dto.ts) */
export interface CreateAppointmentDto {
  fecha: string;        // ISO
  horaInicio: string;   // ISO
  horaFin: string;      // ISO
  duracion: number;     // minutos
  estado?: ApiAppointmentStatus;
  notas?: string;
  sedeId: number;
  serviceId: number;
  profesionalId: number;
  userId: number;
  paymentMethod: ApiPaymentMethod;
  paymentAmount?: number;
  cardNumber?: string;  // requerido si CARD
  expiryDate?: string;  // MM/YY, requerido si CARD
  cvv?: string;         // requerido si CARD
}

/** GET /appointments — respuesta paginada del backend */
export interface Paginated<T> {
  items: T[];
  pagination: {
    page: number; limit: number; total: number;
    totalPages: number; hasNext: boolean; hasPrev: boolean;
  };
}

/** Motivo de fallo de un intento de login — mismo `code` de AuthApi.login() */
export type ApiAccesoMotivo =
  | "USER_NOT_FOUND"
  | "ACCOUNT_INTEGRITY"
  | "INVALID_PASSWORD"
  | "ACCOUNT_INACTIVE"
  | "EMPRESA_BLOQUEADA";

/** GET /auth/accesos — una fila de la auditoría de login (AccesoUsuario) */
export interface ApiAccesoUsuario {
  id: number;
  userId: number | null;
  email: string;
  exito: boolean;
  motivoFallo: ApiAccesoMotivo | string | null;
  ipAddress: string;
  pais: string | null;
  region: string | null;
  ciudad: string | null;
  userAgent: string | null;
  dispositivo: string | null;
  navegador: string | null;
  sistemaOperativo: string | null;
  /** Aproximadas por geoip-lite (centro de la ciudad); null en accesos
      anteriores a la migración o si la IP no se pudo ubicar. */
  latitud?: number | null;
  longitud?: number | null;
  createdAt: string;
  user: { id: number; email: string; role: ApiRole } | null;
}

/** GET /auth/accesos — paginación propia del endpoint (sin hasNext/hasPrev) */
export interface ApiAccesosPage {
  items: ApiAccesoUsuario[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

/** GET /auth/accesos/resumen */
export interface ApiAccesosResumen {
  dias: number;
  total: number;
  fallidos: number;
  exitosos: number;
  paisesDistintos: number;
}

/* ── Monitoreo manual de Bookmy CRM Pro ─────────────────── */
export type ApiEstadoPagoPlan = "PENDIENTE" | "PAGADO" | "VENCIDO";

export interface ApiEmpresaPlanPago {
  id: number;
  empresaId: number;
  monto: number;
  vence: string;
  pagadoEn: string | null;
  estado: ApiEstadoPagoPlan;
  /** ISO 4217; null en los cobros antiguos (EUR) */
  moneda?: string | null;
  metodo?: ApiMetodoCobroPro | null;
  notificado: boolean;
  createdAt: string;
  empresa?: { id: number; nombre: string };
}

export type ApiMetodoCobroPro = "TRANSFERENCIA" | "TARJETA" | "EFECTIVO" | "WISE" | "STRIPE" | "OTRO";

export interface ApiEmpresaPlanPagosPage {
  items: ApiEmpresaPlanPago[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface ApiEmpresaPlanPagosResumen {
  pendientes: number;
  vencidas: number;
  pagadasEsteMes: number;
}

/* ── Liquidaciones Wise (scaffold) ───────────────────────── */
export type ApiEstadoLiquidacionWise = "PENDIENTE" | "ENVIADA" | "COMPLETADA" | "FALLIDA";

export interface ApiLiquidacionWise {
  id: number;
  empresaId: number;
  monto: number;
  moneda: string;
  estado: ApiEstadoLiquidacionWise;
  createdAt: string;
  empresa?: { id: number; nombre: string };
  /** Pago del cliente que la originó (null si se creó a mano). */
  paymentId?: number | null;
  /** Transferencia en Wise: se abre allí para pagarla si quedó PENDIENTE. */
  wiseTransferId?: string | null;
}

/** GET /payments/wise/pendientes — transferencia de un cliente por confirmar. */
export interface ApiTransferenciaWisePendiente {
  id: number;
  totalAmount: number;
  createdAt: string;
  bankResponse: ApiPayment["bankResponse"];
  user: { id: number; email: string };
  appointment: {
    id: number;
    horaInicio: string;
    notas: string | null;
    estado: string;
    sede: { id: number; nombre: string; empresa: { id: number; nombre: string } | null } | null;
  } | null;
}

/** GET /payments/:id/eventos — un paso del historial del pago. */
export interface ApiPaymentEvent {
  id: number;
  paymentId: number | null;
  tipo: string;
  origen: "app" | "stripe" | "wise" | "sistema";
  datos: unknown;
  createdAt: string;
}

/* ── Telemetría del panel/web + distribución de la app ──── */
export interface ApiTelemetriaResumen {
  dias: number;
  pageviews: number;
  appSessions: number;
  visitantesDistintos: number;
  paisesDistintos: number;
}

/** GET /telemetria/serie — un valor por día (UTC), actual y periodo anterior. */
export interface ApiTelemetriaSerie {
  dias: string[];
  actual: { pageviews: number[]; visitantes: number[]; appSessions: number[] };
  previo: { pageviews: number[]; visitantes: number[]; appSessions: number[] };
  paises: { pais: string; eventos: number }[];
}

export interface ApiRankingPagina {
  ruta: string;
  visitas: number;
}

export interface ApiDistribucionPlataforma {
  plataforma: string | null;
  pais: string | null;
  sesiones: number;
}

/* ── Cómo cobra online el negocio (Wise o banco) ─────────── */
export type ApiMetodoCobroOnline = "WISE" | "BANCO";

export interface ApiEmpresaCuentaPago {
  id: number;
  empresaId: number;
  metodo: ApiMetodoCobroOnline;
  wiseEmail: string | null;
  bancoTitular: string | null;
  bancoNumero: string | null;
  bancoTipoCuenta: string | null;
  /** Destinatario creado en Wise: si está, Wise ya validó la cuenta y se
      le puede liquidar. Null si Wise aún no está configurado en Bookmy. */
  wiseRecipientId: string | null;
  /** Moneda en la que recibe: EUR, o COP si cobra en un banco colombiano */
  moneda?: string;
  /* Solo Colombia (COP): lo que Wise exige del titular */
  bancoCodigo?: string | null;
  titularDocumentoTipo?: string | null;
  titularDocumentoNumero?: string | null;
  titularTelefono?: string | null;
  titularDireccion?: string | null;
  titularCiudad?: string | null;
  titularCodigoPostal?: string | null;
}

/** GET /empresas/cuenta-pago/bancos — bancos que Wise admite (vacío sin Wise) */
export interface ApiBancoWise {
  codigo: string;
  nombre: string;
}

/** GET /categories?language= (CategoryTranslation resuelta) */
export interface ApiCategory {
  id: number;
  image?: string | null;
  translations: Array<{ id: number; name: string; description?: string | null; language: string }>;
}

/** Fila de la tabla chat (GET /ChatMessage/messages/:a/:b) */
export interface ApiChatMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  sender_email: string;
  receiver_email: string;
  message_type: "TEXT" | "IMAGE" | "FILE" | "AUDIO";
  message?: string | null;
  file_url?: string | null;
  is_read: boolean;
  created_at: string;
}

/** Respuesta de POST /ChatMessage/upload (multipart, campo "file") */
export interface ApiChatUploadResponse {
  fileUrl: string;
  messageType: "IMAGE" | "FILE";
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/** Respuesta de POST /ChatMessage/upload-audio (multipart, campo "file") */
export interface ApiChatUploadAudioResponse {
  fileUrl: string;
  messageType: "AUDIO";
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/** GET /ChatMessage/contacts/:userId */
export interface ApiChatContact {
  id: number;
  owner_user_id: number;
  contact_user_id: number;
  users_chat_contact_contact_user_idTousers: {
    id: number;
    email: string;
    role: ApiRole;
    fotoPerfil?: string | null;
    UserData?: { name?: string | null } | null;
    /** Sede/empresa que lleva y su nombre (admins y empleados) */
    AdminProfile?: {
      firstName?: string | null;
      lastName?: string | null;
      phone?: string | null;
      photoUrl?: string | null;
      sede?: { id: number; nombre: string } | null;
      empresa?: { id: number; nombre: string } | null;
    } | null;
  };
}

/** DTO de POST /services (create-service.dto.ts) */
export interface CreateServiceDto {
  categoryId: number;
  translations: Array<{ language: string; name: string; description?: string }>;
  prices: Array<{ amount: number; duration: number; currency?: string }>;
  /** Opcional: sedes donde se ofrece. Si no se manda, el backend decide
      su alcance por defecto (igual que hasta ahora, no rompe nada). */
  sedeIds?: number[];
}

/** DTO de PUT /services/:id — todo opcional, se manda solo lo que cambia. */
export interface UpdateServiceDto {
  categoryId?: number;
  translations?: Array<{ language: string; name: string; description?: string }>;
  prices?: Array<{ amount: number; duration: number; currency?: string }>;
  sedeIds?: number[];
}

/* ── ServiceSedeProfesional ──────────────────────────────────
   Tabla que decide de verdad si algo se puede reservar: crear una
   cita valida que exista la terna (sede, servicio, profesional).
   El backend mantiene sincronizada la relación Sede<->Service, que
   es la que usa el control de permisos por empresa. */

/** Fila de GET /service-sede-profesional/by-sede/:s/by-profesional/:p */
export interface ApiServicioAsignable {
  id: number;
  nombre: string;
  descripcion: string;
  categoria: string;
  precios: Array<{ id: number; amount: number; duration: number; currency: string }>;
  asignado: boolean;
  /** id de la fila de service_sede_profesional; null si no está asignado */
  asignacionId: number | null;
  /** Minutos de limpieza/preparación que el backend bloquea tras cada cita */
  tiempoAdicionalMinutos?: number | null;
  /** Si el servicio puede partirse en dos días cuando no entra antes del cierre */
  permiteContinuarOtroDia?: boolean | null;
}

/** DTO de POST /service-sede-profesional */
export interface CreateServiceSedeProfesionalDto {
  sedeId: number;
  serviceId: number;
  profesionalId: number;
}

/** DTO de PATCH /service-sede-profesional/:id */
export interface UpdateServiceSedeProfesionalDto {
  tiempoAdicionalMinutos?: number;
  permiteContinuarOtroDia?: boolean;
}

/* ── ClientManagement (@Controller('clients')) ───────────────
   Endpoint dedicado a los clientes finales. A diferencia de
   /auth/users, ya viene filtrado por role CLIENT, paginado y con
   guard de rol, y pesa ~6 veces menos. */

/** Enum ClientState de schema.prisma */
export type ApiClientState = "enabled" | "disabled" | "blocked";

/** Cliente tal como lo devuelve client-management.service.ts */
export interface ApiClient {
  id: number;
  email: string;
  state: ApiClientState;
  createdAt: string;
  /** Avatar; se resuelve con fotoUrl() */
  fotoPerfil?: string | null;
  userData: {
    name: string;
    phone: string;
    idioma: string;
    gender: string;
    birthdate: string | null;
    hijos?: number | null;
    fechasEspeciales?: string[];
    hijosDetalle?: { nombre: string; fechaNacimiento?: string; genero?: string }[] | null;
    /** Está en `user_data`; `userLocation.address` es otra cosa */
    direccion?: string | null;
    countryId?: number;
  } | null;
  userLocation: {
    address: string | null;
    latitude: number;
    longitude: number;
  } | null;
  /** Solo lo trae GET /clients/:id — lo que la baja conservará. */
  historial?: ApiClientHistorial;
}

/** Registros que atan al cliente y que la baja no puede borrar. */
export interface ApiClientHistorial {
  citas: number;
  pagos: number;
  resenas: number;
  gastos: number;
}

/**
 * DELETE /clients/:id — el backend elige entre borrar de verdad
 * (`deleted`, cliente sin historial) o anonimizar conservando citas y
 * pagos (`anonymized`). El panel usa `mode` para explicar cuál pasó.
 */
export interface ApiClientDeleteResult {
  message: string;
  mode: "deleted" | "anonymized";
  historial: ApiClientHistorial;
}

/** Campos que admite PATCH /clients/:id (UpdateClientDto). */
export interface ClientUpdatePayload {
  name?: string;
  phone?: string;
  email?: string;
  idioma?: string;
  gender?: string;
  birthdate?: string | null;
  direccion?: string;
  countryId?: number;
  state?: ApiClientState;
  hijos?: number;
  fechasEspeciales?: string[];
  hijosDetalle?: { nombre: string; fechaNacimiento?: string; genero?: string }[];
}

/** GET /clients → { clients, pagination } */
export interface ApiClientsPage {
  clients: ApiClient[];
  pagination: {
    page: number; limit: number; total: number;
    totalPages: number; hasNext: boolean; hasPrev: boolean;
  };
}

/** Filtros de GET /clients (ClientListDto). `name` y `email` son
    independientes: enviarlos juntos los combina con AND. */
export interface ClientListParams {
  email?: string;
  name?: string;
  id?: number;
  page?: number;
  limit?: number;
}

/* ── Disponibilidad (HorarioSede · DiaCerradoSede · DisponibilidadProfesional) ──
   Estas tres tablas son la fuente que valida appointment.service.ts al
   crear y al reagendar. Cuando no hay filas, el backend cae al JSON
   `sede.horario` / `sede.diasCerrado`; el panel replica esa precedencia. */

/** GET /horario-sede?sedeId=&activo= — fila de `horario_sede`. */
export interface ApiHorarioSede {
  id: number;
  sedeId: number;
  /** 0 = domingo … 6 = sábado (mismo índice que Date.getDay()) */
  diaSemana: number;
  /** "HH:mm" en hora local de la sede (Europe/Madrid) */
  horaApertura: string;
  horaCierre: string;
  activo: boolean;
  sede?: { id: number; nombre: string };
}

/** GET /dia-cerrado-sede?sedeId=&desde=&hasta= — fila de `dias_cerrados_sede`. */
export interface ApiDiaCerradoSede {
  id: number;
  sedeId: number;
  /** ISO completo; solo interesa la parte de fecha */
  fecha: string;
  motivo?: string | null;
  todoElDia: boolean;
  /** "HH:mm" cuando el cierre es parcial */
  horaInicio?: string | null;
  horaFin?: string | null;
  sede?: { id: number; nombre: string };
}

/** GET /disponibilidad-profesional?profesionalId=&desde=&hasta= */
export interface ApiDisponibilidadProfesional {
  id: number;
  profesionalId: number;
  fecha: string;
  disponible: boolean;
  /** Restringe la franja del profesional ese día concreto */
  horaInicio?: string | null;
  horaFin?: string | null;
  motivo?: string | null;
  profesional?: { id: number; nombre: string; sedeId: number };
}

/* ── GastoModule ────────────────────────────────────────── */

/** Fila de `categorias_gasto`. `isBase` marca las de plataforma:
    las comparten todas las empresas y no se pueden eliminar. */
export interface ApiCategoriaGasto {
  id: number;
  nombre: string;
  /** null en las categorías base (no pertenecen a ninguna empresa) */
  empresaId: number | null;
  isBase: boolean;
  createdAt: string;
}

/** Fila de `gastos` tal como la devuelve gasto.service.ts (gastoInclude). */
export interface ApiGasto {
  id: number;
  descripcion: string;
  total: number;
  /** ISO completo; el panel solo usa la parte de fecha */
  fecha: string;
  ticketUrl?: string | null;
  /** Requiere la migración 20261111120000 */
  proveedor?: string | null;
  estado?: "PAGADO" | "PENDIENTE";
  createdAt: string;
  updatedAt: string;
  categoriaId: number;
  sedeId: number;
  userId: number;
  categoria?: ApiCategoriaGasto;
  sede?: { id: number; nombre: string };
  user?: { id: number; email: string };
}

/** DTO de POST /gastos (create-gasto.dto.ts) */
export interface CreateGastoDto {
  /** máx. 160 caracteres */
  descripcion: string;
  total: number;
  /** IsDateString — "YYYY-MM-DD" es válido */
  fecha: string;
  categoriaId: number;
  sedeId: number;
  ticketUrl?: string;
  proveedor?: string;
  estado?: "PAGADO" | "PENDIENTE";
}

/** DTO de PATCH /gastos/:id — parcial y SIN sedeId (OmitType en el backend:
    un gasto no se puede mover de sede). */
export type UpdateGastoDto = Partial<Omit<CreateGastoDto, "sedeId">>;

/** Respuesta de POST /gastos/upload (gasto.service.ts → storeGastoFile) */
export interface ApiGastoUploadResponse {
  /** URL pública ya resuelta (SFTP o /uploads local) */
  fileUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/** DTO de POST /ChatMessage/messages (send-message.dto.ts) */
export interface SendMessageDto {
  senderId: number;
  receiverId: number;
  senderEmail: string;
  receiverEmail: string;
  messageType: "TEXT" | "IMAGE" | "FILE" | "AUDIO";
  message?: string;
  fileUrl?: string;
}

/** Concepto adicional de una factura (payment_items). */
export interface ApiPaymentItem {
  id: number;
  paymentId: number;
  concepto: string;
  cantidad: number;
  precioUnitario: number;
  /** ISO 4217 ("EUR"/"USD") solo si se cobró en una moneda distinta a la
      del negocio; null = la moneda de la factura. */
  moneda?: string | null;
}

/**
 * Cuerpo del 400 de POST /appointments cuando el servicio no entra completo
 * antes del cierre pero admite partirse en dos días (permiteContinuarOtroDia).
 */
export interface ApiRequiereContinuacion {
  message: string;
  code: "REQUIERE_CONTINUACION";
  continuacion: {
    minutosDisponiblesHoy: number;
    duracionRestante: number;
    horaFinHoySugerida: string;
    proximoDiaDisponible: { fecha: string; horaInicio: string; horaFin: string };
  };
}

/**
 * POST /appointments/con-continuacion — crea las dos partes enlazadas
 * (parte2.extensionDeId === parte1.id). Si para entonces ya no hace falta
 * partir, devuelve una cita normal: hay que soportar las dos formas.
 */
export type ApiConContinuacion =
  | { parte1: ApiAppointment; parte2: ApiAppointment }
  | ApiAppointment;

/** Respuesta de POST /festivos/sincronizar. */
export interface ApiSincronizacionFestivos {
  anio: number;
  pais: string;
  nacionalesCount: number;
  regionalesCount: number;
  /** Fiestas del municipio (CSV oficial de la Seguridad Social) */
  localesCount: number;
  /** Cuántos municipios distintos quedaron cubiertos */
  municipiosCount: number;
  /** Por qué no se cargaron las locales, si no se cargaron (p. ej. otro año) */
  localesOmitidas: string | null;
  regionesFallidas: string[];
  fuente: string;
  fuenteLocales?: string;
}

/**
 * De dónde salen los festivos de una sede (o de una empresa): su país, su
 * región y su municipio, ya resueltos por el backend. El calendario lo
 * escribe encima para que se vea qué se está aplicando — y para que una
 * sede con el municipio mal cargado se note.
 */
export interface ApiContextoFestivos {
  pais: string;
  regiones: string[];
  municipios: string[];
  sedes: {
    sedeId: number;
    nombre: string;
    municipio?: string;
    /** De dónde salió: "provincia" es el campo antiguo, el que miente */
    origenMunicipio?: "municipio" | "localidad" | "direccion" | "provincia";
    region?: string;
  }[];
}

/** GET /backup/resumen — qué tendría la copia, sin generarla. */
export interface ApiResumenBackup {
  /** Tablas que se van a volcar (todas las del esquema) */
  tablas: number;
  /** Filas en total */
  filas: number;
  /** Filas por tabla, para ver de un vistazo qué pesa */
  detalle: Record<string, number>;
  /** Tamaño que ocupa la base en disco ("13 MB"); null si no se pudo leer */
  tamanoBase: string | null;
}

/** Festivo devuelto por GET /festivos. Es informativo: no bloquea el agendado. */
export interface ApiFestivo {
  id: number;
  fecha: string;
  nombre: string;
  /** REGIONAL se llamaba AUTONOMICO: una comunidad es una figura española */
  ambito: "NACIONAL" | "REGIONAL" | "LOCAL";
  pais: string;
  /** ISO 3166-2 sin el prefijo de país ("AN", "CT"); vacío si no aplica */
  region: string | null;
  /** Solo en los LOCAL: el municipio que no trabaja ese día */
  municipio: string | null;
}

/** DTO de POST /festivos/local — alta manual del festivo de un pueblo. */
export interface CrearFestivoLocalDto {
  fecha: string;
  nombre: string;
  municipio: string;
  pais?: string;
}

/* ── Estadísticas ─────────────────────────────────────────── */

/** Filtro común de todas las estadísticas (2.12). `hasta` es inclusivo. */
export interface EstadisticasFiltro {
  desde?: string;
  hasta?: string;
  empresaId?: number;
  sedeId?: number;
  limit?: number;
}

export interface ApiRankingReservas {
  id: number;
  nombre: string;
  reservas: number;
}

export interface ApiRankingEmpleado extends ApiRankingReservas {
  imagen: string | null;
  ingresos: number;
}

export interface ApiRankingCiudad {
  ciudad: string | null;
  usuarios: number;
}

/** Lo más visto: el backend devuelve id y nº de vistas; el nombre se resuelve aparte. */
export interface ApiRankingVistas {
  entityId: number;
  vistas: number;
  /** Nombre ya resuelto por el backend (empresa, sede, servicio, profesional o categoría). */
  nombre?: string;
}

/* ── StockModule (@Controller('stock')) ──────────────────────
   Catálogo de insumos de cada EMPRESA y existencias de cada SEDE.
   Todo arranca vacío y a cero: un negocio recién creado no tiene
   nada hasta que lo da de alta. */

/** Distintivo de la tarjeta del producto en la web (o ninguno: null). */
export type ApiEtiquetaInsumo = "Nuevo" | "Top" | "Oferta";

/** Fila de `insumos`. El catálogo es de la empresa, no de la plataforma. */
export interface ApiInsumo {
  id: number;
  empresaId: number;
  nombre: string;
  categoria: string;
  /** Unidad de medida: ud, bote, pack, caja… */
  unidad: string;
  /** En la moneda del país del negocio. En la web es el precio de venta. */
  precioRef: number;
  /** Objetivo de existencias de las sedes que no tienen uno propio (10 al darlo de alta) */
  maxPorDefecto: number;
  /** Un insumo retirado se archiva (activo: false), no se borra */
  activo: boolean;

  /* ── Ficha para la web del negocio (GET /catalogo-web/:empresaId) ──
     Opcionales: un backend anterior al catálogo web no los manda. */
  /** Sale en el catálogo público */
  publicadoWeb?: boolean;
  subcategoria?: string | null;
  marca?: string | null;
  /** SKU en Amazon / eBay */
  sku?: string | null;
  etiqueta?: ApiEtiquetaInsumo | null;
  /** Texto corto de la tarjeta (hasta 500 caracteres) */
  descripcion?: string | null;
  /** Texto de la página del producto */
  descripcionLarga?: string | null;
  /** La primera es la principal. URL absoluta (espacio web) o "uploads/…" (disco local) */
  imagenes?: string[];
  /** Pares [nombre, valor]: hasta 20, cada texto hasta 120 caracteres */
  especificaciones?: [string, string][] | null;
  /** «Con opciones de capacidad y color» en la página del producto */
  conVariantes?: boolean;
  /** Orden en la web: ascendente y, sin número, al final */
  ordenWeb?: number | null;
}

/**
 * Existencias de un insumo en una sede (stock.service.ts → stockDeSede).
 * Devuelve TODO el catálogo: un insumo del que nunca se compró nada sale
 * a cero, no desaparece.
 */
export interface ApiStockSede {
  sedeId: number;
  insumoId: number;
  insumo: ApiInsumo;
  stock: number;
  /** Capacidad objetivo. Arranca a 0: el backend no la fija al dar de alta. */
  max: number;
}

export type ApiEstadoSolicitud = "PENDIENTE" | "APROBADA" | "RECHAZADA";

/** Línea de un pedido: cuánto se pide de qué insumo. */
export interface ApiSolicitudItem {
  insumoId: number;
  cantidad: number;
  insumo?: ApiInsumo;
}

/**
 * Pedido de reposición de una sede.
 * ⚠️ `sede` y `solicitante` solo vienen en el listado: POST y PATCH
 * devuelven la solicitud con los items y nada más.
 */
export interface ApiSolicitudInventario {
  id: number;
  sedeId: number;
  estado: ApiEstadoSolicitud;
  notas: string | null;
  createdAt: string;
  resueltaEn?: string | null;
  sede?: { id: number; nombre: string };
  /** UserData es una relación 1-a-1 opcional: sin ficha no hay nombre. */
  solicitante?: {
    id: number;
    email: string;
    UserData?: { name: string } | null;
  } | null;
  items: ApiSolicitudItem[];
}

/** Cuerpo de POST /stock/insumos. Solo `nombre` es obligatorio. */
export interface CreateInsumoDto {
  nombre: string;
  categoria?: string;
  unidad?: string;
  precioRef?: number;
  maxPorDefecto?: number;
  /** Obligatorio para el superadmin, que no es de ningún negocio */
  empresaId?: number;
}

/** Ficha web de un insumo tal como la recibe PATCH. `null` borra el valor. */
export interface FichaWebInsumoDto {
  publicadoWeb?: boolean;
  subcategoria?: string | null;
  marca?: string | null;
  /** SKU en Amazon / eBay */
  sku?: string | null;
  etiqueta?: ApiEtiquetaInsumo | null;
  descripcion?: string | null;
  descripcionLarga?: string | null;
  /** Sin especificaciones va [] y no null: es una columna JSON */
  especificaciones?: [string, string][];
  conVariantes?: boolean;
  ordenWeb?: number | null;
}

/** Cuerpo de PATCH /stock/insumos/:id — parcial. */
export type UpdateInsumoDto = Partial<CreateInsumoDto> & FichaWebInsumoDto & {
  activo?: boolean;
  /** Reordena la galería (la primera es la principal) o pone URLs externas */
  imagenes?: string[];
};

/** Cuerpo de POST /stock/solicitudes. Las líneas a 0 las descarta el backend. */
export interface CreateSolicitudInventarioDto {
  sedeId: number;
  notas?: string;
  items: { insumoId: number; cantidad: number }[];
  empresaId?: number;
}

/* ── Monitoreo de uso de Bookmy CRM Pro ───────────────────── */
export type ApiEstadoUsoPro = "ACTIVO" | "BAJO_USO" | "INACTIVO" | "USO_INUSUAL";
export type ApiTipoAvisoUso = "BAJO_USO" | "USO_INUSUAL" | "MANUAL";

/** GET /empresas/uso-pro — una fila por negocio con Pro o en prueba */
export interface ApiUsoEmpresaPro {
  empresaId: number;
  empresa: string;
  email: string | null;
  /** Salen todas las empresas: Free también (opcional por backends viejos). */
  plan?: "PRO" | "FREE";
  enPrueba: boolean;
  citas30: number;
  canceladas30: number;
  actividad30: number;
  accesosFallidos7: number;
  ultimoAcceso: string | null;
  ultimaActividad: string | null;
  profesionales: number;
  estado: ApiEstadoUsoPro;
  motivo: string;
  ultimoAviso: { tipo: ApiTipoAvisoUso; fecha: string } | null;
}

/* ── Referidos ────────────────────────────────────────────── */
export type ApiEstadoReferido = "PENDIENTE" | "RECOMPENSADO" | "ANULADO";

export interface ApiMovimientoPuntos {
  id: number;
  empresaId: number;
  puntos: number;
  motivo: string;
  createdAt: string;
}

/** Niveles del programa de negocios */
export type ApiNivelReferido = "BRONCE" | "PLATA" | "ORO" | "DIAMANTE";
export interface ApiNivelDef { id: ApiNivelReferido; min: number; bono: number }

export interface ApiRecompensaReferido {
  id: number;
  tipo: "REFERIDO" | "BIENVENIDA" | "NIVEL" | "MANUAL";
  meses: number;
  motivo: string;
  aplicadaComo: "CREDITO" | "PRO_GRATIS";
  createdAt: string;
}

/** GET /referidos/mio — «Invita y gana» del dueño del negocio */
export interface ApiReferidosMio {
  codigo: string;
  enlace: string;
  empresa: string;
  recompensa: { meses: number; mesesBienvenida: number };
  niveles: ApiNivelDef[];
  nivel: { actual: ApiNivelDef | null; siguiente: ApiNivelDef | null; faltan: number };
  embudo: { visitas: number; registrados: number; pendientes: number; recompensados: number; anulados: number };
  meses: { ganados: number; credito: number; proGratisHasta: string | null; pagaPro: boolean };
  referidos: {
    id: number;
    empresa: string;
    logo: string | null;
    estado: ApiEstadoReferido;
    meses: number;
    createdAt: string;
    recompensadoEn: string | null;
  }[];
  recompensas: ApiRecompensaReferido[];
  invitacionesRestantesHoy: number;
}

/** GET /referidos/admin — panel del superadmin */
export interface ApiReferidosAdmin {
  resumen: { codigos: number; visitas: number; referidos: number; pendientes: number; recompensados: number; mesesEntregados: number; conversion: number };
  config: { mesesReferidor: number; mesesBienvenida: number; niveles: ApiNivelDef[] };
  ranking: {
    empresaId: number; empresa: string; codigo: string; visitas: number; referidos: number; recompensados: number;
    mesesGanados: number; credito: number; proGratisHasta: string | null; nivel: ApiNivelReferido | null;
  }[];
  referidos: {
    id: number;
    codigo: string;
    referidor: { id: number; nombre: string };
    referida: { id: number; nombre: string };
    estado: ApiEstadoReferido;
    mesesReferidor: number;
    mesesReferida: number;
    createdAt: string;
    recompensadoEn: string | null;
  }[];
}

/* ── Referidos de clientes (programa de cada negocio) ── */
export type ApiTipoDescuento = "PORCENTAJE" | "MONTO";
export type ApiEstadoReferidoCliente = "PENDIENTE" | "COMPLETADO" | "ANULADO";
export type ApiEstadoCupon = "DISPONIBLE" | "USADO" | "VENCIDO" | "ANULADO";

export interface ApiProgramaReferidosCliente {
  activo: boolean;
  tipoReferidor: ApiTipoDescuento;
  valorReferidor: number;
  tipoInvitado: ApiTipoDescuento;
  valorInvitado: number;
  vigenciaDias: number;
  maxPorCliente: number;
  mensaje: string | null;
}

export interface ApiCuponCliente {
  id: number;
  codigo: string;
  tipo: ApiTipoDescuento;
  valor: number;
  motivo: "BIENVENIDA" | "PREMIO";
  estado: ApiEstadoCupon;
  venceEn: string | null;
  usadoEn: string | null;
  descuento: number | null;
  createdAt: string;
  cliente?: { id: number; nombre: string };
}

export interface ApiReferidosClientes {
  empresa: string;
  programa: ApiProgramaReferidosCliente;
  stats: {
    referidos: number; pendientes: number; completados: number;
    cuponesEmitidos: number; cuponesDisponibles: number; cuponesUsados: number; descuentoTotal: number;
  };
  top: { userId: number; nombre: string; invitados: number; completados: number }[];
  referidos: {
    id: number;
    codigo: string;
    estado: ApiEstadoReferidoCliente;
    createdAt: string;
    completadoEn: string | null;
    referidor: { id: number; nombre: string; foto: string | null };
    invitado: { id: number; nombre: string; foto: string | null };
  }[];
  cupones: ApiCuponCliente[];
}

export interface ApiReferidoClienteFicha {
  codigo: string;
  activo: boolean;
  empresa: string;
  regaloInvitado: { tipo: ApiTipoDescuento; valor: number };
  premioReferidor: { tipo: ApiTipoDescuento; valor: number };
  mensaje: string | null;
  invitados: { id: number; nombre: string; estado: ApiEstadoReferidoCliente; createdAt: string }[];
  cupones: ApiCuponCliente[];
}

export interface ApiValidacionCupon {
  codigo: string;
  tipo: ApiTipoDescuento;
  valor: number;
  cliente: { id: number; nombre: string };
  venceEn: string | null;
  descuento: number | null;
}

/* ── Automatizaciones y campañas ──────────────────────────── */
export type ApiAccionAutomatizacion = "EMAIL" | "NOTIFICACION";
export type ApiDestinoAutomatizacion = "EMPRESA" | "SUPERADMINS";
export type ApiEstadoEjecucion = "PENDIENTE" | "ENVIADA" | "FALLIDA" | "OMITIDA";
export type ApiEstadoCampana = "BORRADOR" | "PROGRAMADA" | "ENVIANDO" | "ENVIADA" | "CANCELADA";
export type ApiSegmentoCampana = "TODAS" | "PRO" | "FREE" | "PRUEBA";

export interface ApiEventoAutomatizable {
  evento: string;
  etiqueta: string;
  grupo: string;
}

export interface ApiAutomatizacion {
  id: number;
  nombre: string;
  descripcion: string | null;
  evento: string;
  retrasoMinutos: number;
  accion: ApiAccionAutomatizacion;
  destino: ApiDestinoAutomatizacion;
  asunto: string;
  mensaje: string;
  activa: boolean;
  createdAt: string;
  _count?: { ejecuciones: number };
  ejecuciones?: { estado: ApiEstadoEjecucion; createdAt: string }[];
}

export interface AutomatizacionDto {
  nombre: string;
  descripcion?: string;
  evento: string;
  retrasoMinutos?: number;
  accion?: ApiAccionAutomatizacion;
  destino?: ApiDestinoAutomatizacion;
  asunto: string;
  mensaje: string;
  activa?: boolean;
}

export interface ApiEjecucionAutomatizacion {
  id: number;
  automatizacionId: number;
  empresaId: number | null;
  estado: ApiEstadoEjecucion;
  programadaPara: string;
  ejecutadaEn: string | null;
  error: string | null;
  createdAt: string;
  automatizacion: { nombre: string };
}

export interface ApiCampanaEmail {
  id: number;
  nombre: string;
  asunto: string;
  mensaje: string;
  segmento: ApiSegmentoCampana;
  estado: ApiEstadoCampana;
  programadaPara: string | null;
  enviadaEn: string | null;
  destinatarios: number;
  enviados: number;
  fallidos: number;
  createdAt: string;
}

export interface CampanaDto {
  nombre: string;
  asunto: string;
  mensaje: string;
  segmento?: ApiSegmentoCampana;
  /** ISO; sin fecha queda en borrador */
  programadaPara?: string | null;
}

/* ── Marketing: filtros de clientes y campañas del negocio (MarketingModule) ── */
export interface CriteriosFiltro {
  sedeId?: number;
  genero?: string;
  edadMin?: number;
  edadMax?: number;
  /** 1-12; 0 = el mes en curso */
  cumpleMes?: number;
  cumpleHoy?: boolean;
  ciudad?: string;
  idioma?: string;
  reservasMin?: number;
  sinVisitaDias?: number;
  visitaRecienteDias?: number;
  servicioId?: number;
  nuevosDias?: number;
  conHijos?: boolean;
  fechaEspecial?: string;
  /** Algún hijo cumple años en este mes (1-12); 0 = el mes en curso */
  cumpleHijoMes?: number;
}

export interface ApiClienteFiltrado {
  userId: number;
  nombre: string;
  email: string | null;
  telefono: string | null;
  ciudad: string | null;
  cumpleanos: string | null;
  reservas: number;
  ultimaVisita: string | null;
}

export interface ApiVistaPreviaFiltro {
  total: number;
  conEmail: number;
  conTelefono: number;
  muestra: ApiClienteFiltrado[];
}

export interface ApiFiltroCliente {
  id: number;
  empresaId: number;
  nombre: string;
  criterios: CriteriosFiltro;
  createdAt: string;
  updatedAt: string;
  total: number;
  conEmail: number;
  conTelefono: number;
}

export type ApiCanalCampana = "EMAIL" | "WHATSAPP";

export interface ApiCampanaCliente {
  id: number;
  empresaId: number;
  filtroId: number | null;
  filtro?: { id: number; nombre: string } | null;
  nombre: string;
  canal: ApiCanalCampana;
  asunto: string | null;
  mensaje: string;
  estado: ApiEstadoCampana;
  programadaPara: string | null;
  enviadaEn: string | null;
  destinatarios: number;
  enviados: number;
  fallidos: number;
  createdAt: string;
}

export type ApiProveedorWhatsapp = "TWILIO" | "META";

/** WhatsApp propio del negocio (sin credenciales: nunca salen del backend) */
export interface ApiWhatsappEstado {
  conectado: boolean;
  proveedor: ApiProveedorWhatsapp | null;
  numero: string | null;
  verificadaEn: string | null;
  /** Sin número propio, ¿salen las campañas por el número de Bookmy? */
  respaldoBookmy: boolean;
}

export interface ConectarWhatsappDto {
  empresaId?: number;
  proveedor: ApiProveedorWhatsapp;
  numero?: string;
  twilioAccountSid?: string;
  twilioAuthToken?: string;
  metaPhoneNumberId?: string;
  metaAccessToken?: string;
}

/** Plantilla de mensaje guardada por el negocio para sus campañas */
export interface ApiPlantillaMensaje {
  id: number;
  empresaId: number;
  nombre: string;
  canal: ApiCanalCampana;
  asunto: string | null;
  mensaje: string;
  /** Hasta 2 imágenes como data URL (máx. 100 KB cada una) */
  imagenes: string[] | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlantillaMensajeDto {
  empresaId?: number;
  nombre: string;
  canal: ApiCanalCampana;
  asunto?: string;
  mensaje: string;
  imagenes?: string[];
}

export interface ApiOpcionesMarketing {
  ciudades: string[];
  totalClientes: number;
  canales: { email: boolean; whatsapp: boolean };
}

export interface CampanaClienteDto {
  empresaId?: number;
  filtroId: number;
  nombre: string;
  canal: ApiCanalCampana;
  asunto?: string;
  mensaje: string;
  /** Hasta 2 imágenes (data URL, máx. 100 KB cada una) */
  imagenes?: string[];
  programadaPara?: string;
  borrador?: boolean;
}

/* ── Membresía Bookmy CRM Pro (/membresia) ── */
export type ApiCicloPro = "MENSUAL" | "ANUAL";

export interface ApiPreciosMembresia {
  moneda: string;
  precioMensual: number;
  precioAnual: number;
  sedesIncluidas: number;
  precioSedeExtra: number;
  diasAviso: number;
}

export interface ApiSedesPlan {
  usadas: number;
  incluidas: number;
  extra: number;
  /** null = sin límite (plan gratuito) */
  limite: number | null;
  pro: boolean;
}

export interface ApiPagoMembresia {
  id: number;
  monto: number;
  estado: "PENDIENTE" | "PAGADO" | "VENCIDO" | "CANCELADO";
  ciclo: ApiCicloPro;
  sedesExtra: number;
  pagadoEn: string | null;
  periodoHasta: string | null;
  createdAt: string;
  cubiertoPorReferidos: boolean;
  stripeSessionId: string | null;
}

export interface ApiMembresiaMia {
  empresa: string;
  precios: ApiPreciosMembresia;
  estado: ApiEstadoPlan;
  contratadoManual: boolean;
  proHasta: string | null;
  /** Inicio del periodo Pro en curso; null si no se sabe (meses regalados) */
  proDesde?: string | null;
  diasRestantes: number | null;
  porVencer: boolean;
  ciclo: ApiCicloPro | null;
  sedes: ApiSedesPlan;
  pagos: ApiPagoMembresia[];
  stripeActivo: boolean;
}

export type ApiSituacionMembresia = "AL_DIA" | "POR_VENCER" | "VENCIDA" | "MANUAL" | "PRUEBA" | "REGALO" | "FREE";

export interface ApiMembresiasAdmin {
  precios: ApiPreciosMembresia;
  resumen: {
    activas: number; mensuales: number; anuales: number; porVencer: number; vencidas: number; enPrueba: number;
    ingresosMes: number; ingresosAnio: number; mrr: number;
  };
  empresas: {
    empresaId: number; empresa: string; situacion: ApiSituacionMembresia; ciclo: ApiCicloPro | null;
    proPagadoHasta: string | null; diasRestantes: number | null; sedes: number; limiteSedes: number | null; sedesExtra: number;
  }[];
  pagos: {
    id: number; empresa: { id: number; nombre: string }; monto: number; ciclo: ApiCicloPro; sedesExtra: number;
    pagadoEn: string | null; periodoHasta: string | null; online: boolean; cubiertoPorReferidos: boolean;
  }[];
}

/** Grupo de facturas enviado a la DIAN (GET /payments/dian/envios) */
export interface ApiEnvioDian {
  id: number;
  codigo: string;
  estado: "ENVIADO" | "PENDIENTE" | "RECHAZADO";
  total: number;
  createdAt: string;
  empresaId: number;
  empresaNombre: string | null;
  empresaNit: string | null;
  facturas: {
    paymentId: number;
    numeroFactura: number | null;
    cliente: string | null;
    valor: number;
    fecha: string;
    sedeId: number | null;
  }[];
}

/* ── Nómina (GET /nomina?periodo=AAAA-MM) ── */
export interface ApiLineaNomina {
  concepto: string;
  tipo: "DEVENGO" | "DEDUCCION";
  base?: number;
  pct?: number;
  valor: number;
}

export interface ApiNominaPago {
  id: number;
  periodo: string;
  comprobante: string;
  pais: string;
  moneda: string;
  salarioBase: number;
  comisiones: number;
  otrosDevengos: number;
  devengado: number;
  deducciones: number;
  neto: number;
  detalle: ApiLineaNomina[];
  metodo: "TRANSFERENCIA" | "EFECTIVO";
  estado: "PENDIENTE" | "PAGADO" | "FALLIDO";
  fechaPago: string | null;
  /** Foto o PDF del pago que subió el negocio */
  comprobanteUrl?: string | null;
  createdAt: string;
}

export interface ApiNominaEmpleado {
  profesionalId: number;
  nombre: string;
  imagen: string | null;
  activo: boolean;
  sedeId: number;
  sedeNombre: string | null;
  empresaId: number | null;
  empresaNombre: string | null;
  pais: string;
  moneda: string;
  decimales: number;
  departamento: string | null;
  cargo: string | null;
  salarioBase: number | null;
  comisionPct: number;
  metodoPagoNomina: "TRANSFERENCIA" | "EFECTIVO";
  pagasAnuales: number;
  retencionIrpf: number;
  tipoContrato?: string | null;
  email?: string | null;
  pago: ApiNominaPago | null;
}

/** Concepto propio de la empresa en la nómina */
export interface ApiConceptoNomina {
  concepto: string;
  tipo: "DEVENGO" | "DEDUCCION";
  pct?: number;
  valor?: number;
}

/** GET /nomina/config: porcentajes efectivos y los oficiales por defecto */
export interface ApiNominaConfig {
  empresaId: number;
  empresaNombre: string;
  pais: string;
  moneda: string;
  decimales: number;
  valores: Record<string, number | boolean>;
  porDefecto: Record<string, number | boolean>;
  otros: ApiConceptoNomina[];
  editable: boolean;
}

export interface ApiNominaMes {
  periodo: string;
  empleados: ApiNominaEmpleado[];
}

export interface ApiNominaHistorico {
  periodo: string;
  total: number;
  pagados: number;
  empleados: number;
}

/* ── Prospectos (GET /prospectos) ── */
export type ApiEstadoProspecto = "NUEVO" | "CONTACTADO" | "EN_PROCESO" | "CONVERTIDO";
export type ApiOrigenProspecto = "WHATSAPP" | "MANUAL" | "WEB" | "REDES" | "REFERIDO" | "OTRO";
export interface ApiProspecto {
  id: number;
  empresaId: number | null;
  nombre: string;
  telefono: string | null;
  email: string | null;
  nota: string | null;
  origen: ApiOrigenProspecto;
  estado: ApiEstadoProspecto;
  orden: number;
  ultimoContacto: string | null;
  createdAt: string;
  updatedAt: string;
}

/* ── Contabilidad (Bookmy Platino) · Centro documental ─────────
   @Controller('contabilidad/documentos') del backend. */
export type ApiTipoDocumentoContable =
  | "CONTRATO" | "FACTURA_VENTA" | "FACTURA_COMPRA" | "COMPROBANTE"
  | "EXTRACTO" | "IMPUESTO" | "NOMINA" | "OTRO";

/** Un documento. El archivo no viaja aquí: se pide aparte, con sesión. */
export interface ApiDocumentoContable {
  id: number;
  empresaId: number;
  tipo: ApiTipoDocumentoContable;
  titulo: string;
  notas: string | null;
  tercero: string | null;
  numero: string | null;
  importe: number | null;
  /** ISO; solo cuenta la fecha */
  fechaDocumento: string | null;
  venceEl: string | null;
  etiquetas: string[];
  archivoNombre: string;
  mimeType: string;
  /** Bytes */
  tamano: number;
  /** Con fecha: está en la papelera */
  eliminadoEn: string | null;
  createdAt: string;
  updatedAt: string;
  subidoPor: { id: number; email: string } | null;
}

export interface ApiDocumentosPagina {
  items: ApiDocumentoContable[];
  total: number;
  pagina: number;
  limite: number;
}

/** GET /contabilidad/documentos/resumen */
export interface ApiDocumentosResumen {
  total: number;
  porTipo: { tipo: ApiTipoDocumentoContable; total: number }[];
  bytesUsados: number;
  bytesCuota: number;
  vencenPronto: number;
  vencidos: number;
  enPapelera: number;
  diasVencePronto: number;
}

/** Filtros de GET /contabilidad/documentos */
export interface DocumentosFiltro {
  q?: string;
  tipo?: ApiTipoDocumentoContable | "";
  desde?: string;
  hasta?: string;
  vence?: "PRONTO" | "VENCIDOS" | "";
  papelera?: "1" | "";
  pagina?: number;
  limite?: number;
  /** Solo superadmin */
  empresaId?: number;
}

/** Datos editables de un documento (PATCH); null borra el valor. */
export interface DocumentoDatosDto {
  titulo?: string;
  tipo?: ApiTipoDocumentoContable;
  notas?: string | null;
  tercero?: string | null;
  numero?: string | null;
  importe?: number | null;
  fechaDocumento?: string | null;
  venceEl?: string | null;
  etiquetas?: string[];
}

/* ── Asistente Bookmy (src/asistente-bookmy en el backend) ─────────
   Espejo de asistente-bookmy.tipos.ts. Las TARJETAS son lo que se
   pinta debajo de cada mensaje del asistente.
   · `prueba` sigue llegando, pero ya no hay modo prueba: es false
     salvo en las conversaciones de prueba antiguas (canal PRUEBA).
   · `cliente` solo llega en el asistente del negocio: dice para quién
     es la cita (ApiClienteEnTarjeta). */

/** El cliente del que habla una tarjeta del asistente del negocio.
    `contacto` llega ENMASCARADO («…678», «a***@gmail.com»): el teléfono
    o el correo completos no se enseñan. */
export interface ApiClienteEnTarjeta {
  id: number;
  nombre: string;
  contacto: string | null;
}

export type ApiTarjetaAsistente =
  | { tipo: "cliente"; visitas: number; texto: string }
  | {
      tipo: "opciones";
      titulo: string;
      opciones: {
        ref: string; sedeId: number; sede: string; empresa: string | null; direccion: string | null;
        distancia: string | null; servicioId: number; servicio: string; precio: string; duracion: string;
        imagen: string | null; valoracion: number | null;
      }[];
    }
  | {
      tipo: "sede";
      sedeId: number; nombre: string; empresa: string | null; direccion: string | null; imagen: string | null;
      valoracion: number | null; horario: string;
      servicios: { servicioId: number; nombre: string; precio: string; duracion: string }[];
    }
  | {
      tipo: "huecos";
      titulo: string; fecha: string; sede: string; servicio: string;
      huecos: { ref: string; hora: string; profesional: string; texto: string }[];
    }
  | {
      tipo: "extra";
      servicioId: number; servicio: string; precio: string; duracion: string;
      motivo: "historial" | "combinado" | "similar"; etiqueta: string;
    }
  | {
      tipo: "resumen";
      propuesta: string; sede: string; direccion: string | null; fecha: string;
      lineas: { servicio: string; profesional: string; hora: string; precio: string }[];
      total: string; pago: string; prueba: boolean;
      cliente?: ApiClienteEnTarjeta;
    }
  | {
      tipo: "confirmada";
      citas: { id: number | null; servicio: string; profesional: string; hora: string }[];
      sede: string; direccion: string | null; fecha: string; total: string; pago: string;
      recordatorio: string | null; prueba: boolean; avisos: string[];
      cliente?: ApiClienteEnTarjeta;
    }
  | {
      tipo: "cancelacion";
      propuesta: string;
      cita: { servicio: string; sede: string; fecha: string; hora: string; profesional: string };
      prueba: boolean;
      cliente?: ApiClienteEnTarjeta;
    }
  | {
      tipo: "cancelada";
      cita: { servicio: string; sede: string; fecha: string; hora: string };
      prueba: boolean;
      cliente?: ApiClienteEnTarjeta;
    }
  | {
      tipo: "citas";
      citas: {
        ref: string; id: number; servicio: string; sede: string; fecha: string; hora: string; profesional: string; estado: string;
        cliente?: ApiClienteEnTarjeta;
        /** false: ya no se puede cancelar ni mover (empezó o pasó, o no
            está pendiente ni confirmada); la tarjeta no ofrece «Mover»
            ni «Cancelar». Sin el campo, se ofrecen. */
        modificable?: boolean;
      }[];
    }
  | { tipo: "accion"; texto: string; pantalla: string; params: Record<string, string | number> }
  | { tipo: "aviso"; texto: string };

export interface ApiMensajeAsistente {
  id: number;
  rol: "user" | "assistant";
  texto: string | null;
  tarjetas: ApiTarjetaAsistente[];
  createdAt: string;
}

export interface ApiEstadoAsistente {
  disponible: boolean;
  activo: boolean;
  nombre: string;
  saludo: string;
  sugerencias: string[];
  /** Por qué no está disponible. «solo_clientes»: el rol no es CLIENT
      (dueños, empleados y también el superadmin, porque ya no hay modo
      prueba); entonces disponible y activo son false, y preferencia,
      conversacion, conversacion/nueva y chat responden 403. El dueño y
      el admin de sede tienen su propio asistente (ApiEstadoNegocio). */
  motivo: "apagado" | "sin_proveedor" | "solo_clientes" | null;
}

export type ApiAccionAsistente =
  | { tipo: "elegir_hueco" | "elegir_opcion" | "confirmar" | "cancelar_cita"; ref: string }
  | { tipo: "aceptar_extra"; servicioId: number }
  | { tipo: "rechazar_extra" };

/** Respuesta de POST /asistente-bookmy/chat. Un turno puede tardar
    hasta ~90 s. Si otro turno de la misma conversación sigue en marcha,
    responde 409 { message } en el idioma de la cuenta: el panel enseña
    su propio texto (asistente.ocupado) y NO lo reenvía solo. */
export interface ApiRespuestaAsistente {
  conversacionId: string;
  mensaje: ApiMensajeAsistente;
  /** @deprecated Siempre false: ya no hay modo prueba. Se sigue
      enviando por compatibilidad con la app. */
  modoPrueba: boolean;
  /** Mensajes que le quedan hoy (día UTC) a quien escribe: el tope por
      usuario cuenta todos los canales. null si el backend no lo da. */
  restantesHoy: number | null;
}

export interface ApiConversacionActualAsistente {
  conversacionId: string | null;
  mensajes: ApiMensajeAsistente[];
  /** @deprecated Siempre false: ya no hay modo prueba. */
  modoPrueba: boolean;
}

export interface ApiProveedorAsistente {
  nombre: "anthropic" | "openai" | null;
  /** El modelo que usa el servidor cuando el `modelo` de la config está
      vacío: ASISTENTE_BOOKMY_MODEL o, si no está, el del proveedor
      (ANTHROPIC_MODEL / OPENAI_MODEL o el de fábrica). Con un modelo
      guardado en la config contesta ese, y el panel no nombra este como
      «el que se usa». null sin proveedor. */
  modelo: string | null;
  claveConfigurada: boolean;
}

export interface ApiConfigAsistente {
  /** El de la APP: apagado, ningún cliente lo ve en su app. */
  activo: boolean;
  /** El del panel: apagado, ningún negocio puede usar su asistente.
      Para apagárselo a un negocio solo, ver ApiFilaNegocioAdmin.activo. */
  activoNegocios: boolean;
  nombre: string;
  saludo: string;
  sugerencias: string[];
  indicaciones: string | null;
  /** 1..1000. Mensajes de una persona al día, en todos los canales. */
  topeUsuarioDia: number;
  /** 1..1 000 000. Mensajes de toda la plataforma al día: app y panel
      de los negocios (las pruebas antiguas no cuentan). */
  topeDiario: number;
  /** 1..10 000. Mensajes del panel de un mismo negocio al día, sumando
      a todos sus usuarios. */
  topeNegocioDia: number;
  /** 7..3650 */
  diasRetencion: number;
  /** null o "" = el del servidor. Si no: empieza por letra o número y
      sigue con hasta 79 letras, números o . _ : / - (sin espacios). */
  modelo: string | null;
  updatedAt: string;
  proveedor: ApiProveedorAsistente;
}

export type ConfigAsistenteDto = Partial<Omit<ApiConfigAsistente, "updatedAt" | "proveedor">>;

/** GET admin/resumen?dias. Los campos de siempre cuentan solo la APP,
    salvo `hoy`, que suma la app y el panel. Lo del panel de los negocios
    va en `negocio` y en las columnas `…Negocio` de la serie. */
export interface ApiResumenAsistente {
  periodoDias: number;
  conversaciones: number;
  mensajes: number;
  usuarios: number;
  reservas: number;
  extras: number;
  conversion: number;
  importes: { moneda: string; total: number }[];
  tokens: { entrada: number; salida: number };
  errores: number;
  /** usuarios que lo activaron en su app (viene apagado) */
  usuariosConAsistenteActivo: number;
  recordatorios: Record<string, number>;
  /** Hoy (día UTC) en toda la plataforma: app y panel de los negocios,
      frente a topeDiario. */
  hoy: { mensajes: number; tope: number };
  /** Por día: `mensajes` y `reservas` de la app; `…Negocio`, del panel. */
  serie: { dia: string; mensajes: number; reservas: number; mensajesNegocio: number; reservasNegocio: number }[];
  proveedor: ApiProveedorAsistente;
  /** El asistente del negocio (canal NEGOCIO) en el periodo. */
  negocio: {
    conversaciones: number;
    mensajes: number;
    mensajesHoy: number;
    usuarios: number;
    /** Negocios que lo usaron en el periodo */
    negociosConUso: number;
    reservas: number;
    cancelaciones: number;
    cambios: number;
    /** Clientes dados de alta desde el chat */
    altas: number;
    tokens: { entrada: number; salida: number };
    errores: number;
  };
  /** Gasto de IA ESTIMADO por los tokens guardados y el precio de cada
      modelo. null si el modelo no tiene precio conocido. */
  costeEstimado: { app: number | null; negocio: number | null; moneda: "USD" };
}

/** Canal de una conversación: APP (un cliente en la app), NEGOCIO (el
    dueño o un admin de sede en el panel) o PRUEBA (las del superadmin
    de antes: ya no se crean, se ven hasta que caducan). */
export type ApiCanalAsistente = "APP" | "NEGOCIO" | "PRUEBA";

export interface ApiConversacionAsistenteFila {
  id: string;
  canal: ApiCanalAsistente;
  turnos: number;
  reservas: number;
  createdAt: string;
  updatedAt: string;
  usuario: { id: number; email: string; nombre: string | null };
  /** El negocio de una conversación del panel (canal NEGOCIO); null en las demás. */
  empresa: { id: number; nombre: string } | null;
  ultimo: { rol: string; texto: string | null; error: boolean } | null;
}

export interface ApiConversacionesAsistente {
  total: number;
  pagina: number;
  limite: number;
  items: ApiConversacionAsistenteFila[];
}

export interface ApiConversacionAsistenteDetalle {
  id: string;
  canal: ApiCanalAsistente;
  turnos: number;
  reservas: number;
  createdAt: string;
  updatedAt: string;
  usuario: { id: number; email: string; nombre: string | null };
  /** El negocio de una conversación del panel (canal NEGOCIO); null en las demás. */
  empresa: { id: number; nombre: string } | null;
  /** En una conversación del canal NEGOCIO, `tarjetas` trae también las
      tarjetas del negocio (ApiTarjetaNegocio): la transcripción las pinta
      como las vio quien escribía. Las de la app son parte de ellas. */
  mensajes: (ApiMensajeVisibleNegocio & {
    herramientas: { herramienta: string; resumen: string }[] | null;
    modelo: string | null;
    tokensEntrada: number | null;
    tokensSalida: number | null;
    error: boolean;
  })[];
}

/** GET admin/negocios?dias&q&pagina&limite: una fila de «Uso por
    negocio». Salen TODAS las empresas, con o sin uso: primero las que
    más mensajes tienen y luego por nombre. */
export interface ApiFilaNegocioAdmin {
  empresaId: number;
  nombre: string;
  plan: "FREE" | "PRO" | "PLATINO";
  /** Tiene Pro o Platino (planEfectivo PRO): puede usar el asistente. */
  conPlan: boolean;
  /** El interruptor de este negocio (sin fila en el servidor = true). */
  activo: boolean;
  /* El panel de este negocio (canal NEGOCIO) en el periodo */
  mensajes: number;
  conversaciones: number;
  usuarios: number;
  /* Lo que hizo su asistente en el periodo (origen NEGOCIO) */
  reservas: number;
  cancelaciones: number;
  cambios: number;
  altas: number;
  /** Citas que el asistente de la APP trajo a este negocio. */
  reservasDesdeApp: number;
  tokensEntrada: number;
  tokensSalida: number;
  /** Estimado; null si el modelo no tiene precio conocido. */
  costeEstimadoUsd: number | null;
  /** ISO del último mensaje del canal NEGOCIO; null si nunca lo usó. */
  ultimoUso: string | null;
}

export interface ApiNegociosAdmin {
  filas: ApiFilaNegocioAdmin[];
  total: number;
  pagina: number;
  limite: number;
}

/** PUT admin/negocios/:empresaId: enciende o apaga el asistente de un
    negocio. Devuelve su ApiFilaNegocioAdmin. */
export interface NegocioAsistenteDto {
  activo: boolean;
}

/* ── Asistente Bookmy del negocio (asistente-bookmy/negocio) ───────
   Espejo de asistente-negocio.tipos.ts del backend. Es el chat del
   panel para el dueño (COMPANY_ADMIN) y el administrador de sede
   (BRANCH_ADMIN), con Pro o Platino. Reserva, cancela y mueve citas y
   da de alta clientes DE VERDAD, siempre tras una confirmación. El
   negocio y la sede los pone el backend con la sesión: el panel no
   los manda. */

/** Por qué no está disponible. El backend mira, en este orden:
    · «sin_alcance»: la sesión no tiene un negocio (dueño) o una sede
      (admin de sede) válidos, o la empresa está bloqueada.
    · «sin_plan»: el negocio no tiene Pro ni Platino.
    · «apagado»: el superadmin lo apagó para todos los negocios.
    · «negocio_apagado»: el superadmin lo apagó para este negocio.
    · «sin_proveedor»: el servidor no tiene proveedor de IA. */
export type ApiMotivoNegocio = "apagado" | "sin_proveedor" | "negocio_apagado" | "sin_plan" | "sin_alcance" | null;

/** GET asistente-bookmy/negocio/estado: SIEMPRE 200 para el dueño y el
    admin de sede (el motivo dice por qué no está disponible). */
export interface ApiEstadoNegocio {
  disponible: boolean;
  /** El nombre del asistente (config.nombre) */
  nombre: string;
  /** Fijo, en el idioma de la cuenta */
  saludo: string;
  /** Fijas, en el idioma de la cuenta (máx. 4) */
  sugerencias: string[];
  /** null sin alcance. Al admin de sede le llega solo su sede. */
  negocio: { empresaId: number; nombre: string; sedes: { id: number; nombre: string }[] } | null;
  rol: "COMPANY_ADMIN" | "BRANCH_ADMIN";
  motivo: ApiMotivoNegocio;
  /** Mensajes que quedan hoy (día UTC): lo menos que quede entre el tope
      por usuario y el del negocio. null si no se sabe. */
  restantesHoy: number | null;
}

/** Clientes encontrados: un botón por cliente, que manda
    { tipo: "elegir_cliente", ref: "k1" }. `deFuera`: no es de la cartera
    del negocio; salió de una búsqueda EXACTA por correo o teléfono. */
export interface ApiTarjetaClientes {
  tipo: "clientes";
  titulo: string;
  clientes: { ref: string; id: number; nombre: string; contacto: string | null; visitas: number | null; deFuera: boolean }[];
}

/** Propuesta de alta de un cliente: Confirmar / Cambiar. `aviso` es el
    texto de consentimiento del alta del panel. */
export interface ApiTarjetaAltaCliente {
  tipo: "alta_cliente";
  propuesta: string;
  nombre: string;
  telefono: string;
  email: string;
  aviso: string;
}

export interface ApiTarjetaClienteCreado {
  tipo: "cliente_creado";
  cliente: ApiClienteEnTarjeta;
  texto: string;
}

/** Propuesta de cambio de una cita (día, hora y/o profesional):
    Confirmar / Cambiar. */
export interface ApiTarjetaCambio {
  tipo: "cambio";
  propuesta: string;
  cliente: ApiClienteEnTarjeta | null;
  servicio: string;
  sede: string;
  antes: { fecha: string; hora: string; profesional: string };
  despues: { fecha: string; hora: string; profesional: string };
}

/** La cita ya movida. `citaId` sirve para «Ver la reserva» (R-<citaId>). */
export interface ApiTarjetaCambiada {
  tipo: "cambiada";
  citaId: number;
  cliente: ApiClienteEnTarjeta | null;
  servicio: string;
  sede: string;
  fecha: string;
  hora: string;
  profesional: string;
}

/** Las tarjetas que pueden llegar en el chat del negocio: las de la app
    (con `cliente`) y las suyas. Las de la app «accion» (pantallas de la
    app) y «extra» no se usan en el negocio. */
export type ApiTarjetaNegocio =
  | ApiTarjetaAsistente
  | ApiTarjetaClientes
  | ApiTarjetaAltaCliente
  | ApiTarjetaClienteCreado
  | ApiTarjetaCambio
  | ApiTarjetaCambiada;

export interface ApiMensajeVisibleNegocio {
  id: number;
  rol: "user" | "assistant";
  texto: string | null;
  tarjetas: ApiTarjetaNegocio[];
  createdAt: string;
}

/** GET negocio/conversacion, y POST negocio/conversacion/nueva (vacía). */
export interface ApiConversacionNegocio {
  conversacionId: string | null;
  mensajes: ApiMensajeVisibleNegocio[];
  restantesHoy: number | null;
}

/** POST negocio/chat. Como el de la app: 409 si otro turno de la
    conversación sigue en marcha y 429 (con retryAfterSeconds) si se
    escribe demasiado deprisa. */
export interface ApiRespuestaChatNegocio {
  conversacionId: string;
  mensaje: ApiMensajeVisibleNegocio;
  restantesHoy: number | null;
}

/** El botón de una tarjeta del negocio. `ref` cumple /^[hpck]\d{1,4}$/
    (h huecos, p propuestas, c citas, k clientes): «elegir_hueco» lleva
    un hueco; «elegir_cliente», un cliente; «confirmar», la propuesta;
    «cancelar_cita» y «mover_cita», la cita. */
export interface ApiAccionNegocio {
  tipo: "elegir_hueco" | "elegir_cliente" | "confirmar" | "cancelar_cita" | "mover_cita";
  ref: string;
}

/* ── Qore: tiendas online (Amazon, eBay) ─────────────────── */
export type ApiPlataformaMarketplace = "AMAZON" | "EBAY";

/** Cuenta conectada (GET /stock/marketplaces). Nunca trae credenciales. */
export interface ApiCuentaMarketplace {
  id: number;
  plataforma: ApiPlataformaMarketplace;
  alias: string;
  vendedorId: string;
  mercado: string;
  activa: boolean;
  ultimaSincronizacion: string | null;
  ultimoResultado: string | null;
  ultimoOk: boolean | null;
  createdAt: string;
}

export interface ApiMarketplaces {
  cuentas: ApiCuentaMarketplace[];
  productosConSku: number;
  productosSinSku: number;
}

export interface CrearCuentaMarketplaceDto {
  plataforma: ApiPlataformaMarketplace;
  alias: string;
  vendedorId: string;
  mercado: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  empresaId?: number;
}

export interface ApiSyncMarketplaces {
  productos: number;
  resultados: {
    cuentaId: number;
    alias: string;
    ok: boolean;
    enviados: number;
    fallidos: { sku: string; error: string }[];
    error?: string;
  }[];
}
