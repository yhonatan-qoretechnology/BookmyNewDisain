/* ============================================================
   API · Módulos — espejo de los servicios del backend
   Cada bloque replica un módulo NestJS (auth, empresa, sede,
   profesional, service, appointment, resena, payment).
============================================================ */
import { http, qs } from "./http";
import { EP } from "./endpoints";
import { cabecerasRecaptcha } from "@/lib/recaptcha";
import type {
  ApiCicloPro, ApiMembresiaMia, ApiMembresiasAdmin, ApiPreciosMembresia, ApiSedesPlan,
  ApiAccionAsistente, ApiConfigAsistente, ApiConversacionActualAsistente, ApiConversacionAsistenteDetalle,
  ApiConversacionesAsistente, ApiEstadoAsistente, ApiRespuestaAsistente, ApiResumenAsistente, ConfigAsistenteDto,
  ApiAccionNegocio, ApiCanalAsistente, ApiConversacionNegocio, ApiEstadoNegocio, ApiFilaNegocioAdmin, ApiNegociosAdmin,
  ApiRespuestaChatNegocio, NegocioAsistenteDto,
  ApiCuponCliente, ApiProgramaReferidosCliente, ApiReferidoClienteFicha, ApiReferidosClientes, ApiTipoDescuento, ApiValidacionCupon,
  ApiCampanaCliente, ApiFiltroCliente, ApiOpcionesMarketing, ApiPlantillaMensaje, ApiVistaPreviaFiltro, ApiWhatsappEstado, CampanaClienteDto, ConectarWhatsappDto, CriteriosFiltro, PlantillaMensajeDto,
  ApiAccesosPage, ApiAccesosResumen,
  ApiAdminCreateResponse, ApiAppointment, ApiAppointmentStatus, ApiExtendResult, ApiCategory, ApiCategoriaGasto, ApiChatContact, ApiChatMessage, ApiChatUploadResponse, ApiChatUploadAudioResponse,
  ApiAutomatizacion, ApiCampanaEmail, ApiEjecucionAutomatizacion, ApiEventoAutomatizable,
  ApiReferidosAdmin, ApiReferidosMio, ApiSegmentoCampana, ApiUsoEmpresaPro, AutomatizacionDto, CampanaDto,
  ApiBancoWise, ApiDistribucionPlataforma, ApiEmpresaCuentaPago, ApiEmpresaPlanPago, ApiEmpresaPlanPagosPage, ApiEmpresaPlanPagosResumen,
  ApiEstadoPagoPlan, ApiLiquidacionWise, ApiMetodoCobroOnline, ApiPaymentEvent, ApiTransferenciaWisePendiente, ApiRankingPagina, ApiTelemetriaResumen, ApiTelemetriaSerie,
  ApiClient, ApiClientDeleteResult, ApiClientsPage, ApiDiaCerradoSede,
  ApiDisponibilidadProfesional, ApiEmpresa, ApiEstadoPlan,
  ApiGasto, ApiGastoUploadResponse, ApiHorarioSede, ApiProfesionalDetalle,
  ApiDocumentoContable, ApiDocumentosPagina, ApiDocumentosResumen, DocumentoDatosDto, DocumentosFiltro,
  ApiNotification, ApiNotificationsListResponse,
  ApiPais, ApiPayment, ApiPaymentFiltered, ApiPaymentItem, ApiFestivo, ApiContextoFestivos,
  ApiResumenBackup,
  ApiRankingReservas, ApiRankingEmpleado, ApiRankingCiudad, ApiRankingVistas, EstadisticasFiltro, ApiProfesional, ApiProfesionalAcceso, ApiProfesionalDeSede,
  ApiProfesionalCreateResponse, ApiResena, ApiSede, ApiService,
  ApiEmpresaKyc, ApiKycPendiente, CrearFestivoLocalDto,
  ApiServicioAsignable, ApiSincronizacionFestivos, ApiUser, ApiConContinuacion,
  ApiInsumo, ApiStockSede, ApiSolicitudInventario,
  CreateInsumoDto, UpdateInsumoDto, CreateSolicitudInventarioDto,
  UpdateServiceSedeProfesionalDto,
  ClientListParams, ClientUpdatePayload, ContactoDto, CreateClientDto, CreateAppointmentDto, CreateGastoDto, CreateServiceDto,
  CreateServiceSedeProfesionalDto, LoginResponse, Paginated,
  RegisterUserDto, RegistroNegocioDto, SendMessageDto, UpdateGastoDto, UpdateServiceDto,
} from "./types";

/* ── AuthModule ─────────────────────────────────────────── */
export const AuthApi = {
  /** POST /auth/login → { user, token } | { error } (además el
      backend deja el cookie httpOnly `access_token`) */
  /* reCAPTCHA opcional en el backend: si hay token, se verifica */
  login: async (email: string, password: string) =>
    http.post<LoginResponse>(EP.login, { email, password }, await cabecerasRecaptcha("login")),

  /** GET /auth/users (requiere JWT). Devuelve la lista de usuarios;
      los clientes finales tienen role === "CLIENT". */
  findAllUsers: () => http.get<ApiUser[]>(EP.users),

  /**
   * POST /auth/register — alta de usuario. Se usa para dar acceso al
   * panel a un empleado (role EMPLOYEE) desde la sección Personal.
   * ⚠️ El backend responde `{ user }` o el propio usuario según versión:
   * se contemplan ambas formas al leer el id.
   */
  register: (dto: RegisterUserDto) =>
    http.post<{ user?: ApiUser; id?: number } & Partial<ApiUser>>(EP.register, dto),

  updateUser: (id: number, data: Record<string, unknown>) =>
    http.patch(EP.userById(id), data),

  /** PATCH /auth/users/:id/password { currentPassword, newPassword } */
  changePassword: (id: number, currentPassword: string, newPassword: string) =>
    http.patch(EP.userPassword(id), { currentPassword, newPassword }),

  /**
   * Auditoría de login — pantalla "Seguimiento y Control" (solo SUPER_ADMIN).
   * El backend ya pagina y filtra: acá solo se reenvían los parámetros.
   */
  accesos: {
    list: (params?: {
      page?: number; limit?: number; userId?: number; email?: string;
      pais?: string; soloFallidos?: boolean; desde?: string; hasta?: string;
    }) =>
      http.get<ApiAccesosPage>(
        EP.accesos + qs({ ...params, soloFallidos: params?.soloFallidos ? "true" : undefined })
      ),
    resumen: (dias?: number) =>
      http.get<ApiAccesosResumen>(EP.accesosResumen + qs({ dias })),
  },
};

/* ── AdminManagementModule — altas de COMPANY_ADMIN / BRANCH_ADMIN ──
   Distinto de AuthApi.register: crea usuarios CON AdminProfile
   (empresaId/sedeId) para que puedan entrar al panel como dueños de
   empresa o administradores de sede. Ambos POST exigen multipart
   aunque no se suba foto (CreateAdminUserDto del backend). */
export const AdminApi = {
  /** GET /admin/admins — todos los administradores de la plataforma. */
  findAll: () => http.get<ApiUser[]>(EP.admins),
  /** GET /admin/admins/:userId */
  findOne: (userId: number) => http.get<ApiUser>(EP.adminById(userId)),
  /** POST /admin/companies/:empresaId/admins (multipart) — dueño de empresa. */
  createCompanyAdmin: (empresaId: number, form: FormData) =>
    http.postForm<ApiAdminCreateResponse>(EP.createCompanyAdmin(empresaId), form),
  /** POST /admin/branches/:sedeId/admins (multipart) — admin de sede. */
  createBranchAdmin: (sedeId: number, form: FormData) =>
    http.postForm<ApiAdminCreateResponse>(EP.createBranchAdmin(sedeId), form),
  /** PATCH /admin/admins/:userId (multipart: datos + photoFile opcional) */
  update: (userId: number, form: FormData) => http.patchForm<ApiUser>(EP.adminById(userId), form),
  /** DELETE /admin/admins/:userId */
  remove: (userId: number) => http.delete(EP.adminById(userId)),
};

/* ── Recuperación de contraseña por OTP ─────────────────────
   Flujo de tres pasos contra AuthModule. Son endpoints públicos:
   quien ha olvidado la contraseña no tiene token. */
/** Formularios públicos de bookmy.es — POST /contacto, con reCAPTCHA obligatorio. */
export const ContactoApi = {
  enviar: async (dto: ContactoDto) =>
    http.post<{ ok: true }>(EP.contacto, dto, await cabecerasRecaptcha("contacto")),
};

export const PasswordSetupApi = {
  /** GET — comprueba el enlace sin gastarlo. */
  validar: (token: string) =>
    http.get<{ valido: true; email: string }>(EP.passwordSetupValidate + qs({ token })),
  /** PATCH — fija la contrasena y gasta el token. */
  completar: async (token: string, password: string) =>
    http.patch<{ message: string }>(EP.passwordSetupComplete, { token, password }, await cabecerasRecaptcha("fijar_password")),
};

export const PasswordRecoveryApi = {
  /**
   * Paso 1 — POST /auth/users/password/otp/request { email }.
   * Genera un código de 6 dígitos, lo guarda con 5 minutos de vigencia
   * y lo envía por correo.
   * @throws ApiError 404 si el correo no está registrado.
   */
  solicitar: async (email: string) =>
    http.post<{ message: string }>(EP.passwordOtpRequest, { email }, await cabecerasRecaptcha("recuperar_password")),

  /**
   * Paso 2 — POST /auth/users/password/otp/validate { email, code }.
   * Comprueba el código sin consumirlo, para poder avisar antes de
   * pedir la contraseña nueva.
   * @throws ApiError 400 si es inválido o ha caducado.
   */
  validar: (email: string, code: string) =>
    http.post<{ message: string }>(EP.passwordOtpValidate, { email, code }),

  /**
   * Paso 3 — PATCH /auth/users/password/otp/change.
   * Cambia la contraseña y marca el OTP como usado.
   * @param newPassword Mínimo 6 caracteres y distinta de la actual.
   */
  cambiar: (email: string, code: string, newPassword: string) =>
    http.patch<{ message: string }>(EP.passwordOtpChange, {
      email,
      code,
      newPassword,
    }),
};

/* ── ServiceSedeProfesionalModule ────────────────────────────
   Fuente de verdad de "quién presta qué y dónde". Ojo: no confundir
   con POST /sedes/:id/servicios, que solo toca la relación de
   pertenencia y NO hace que un servicio se pueda reservar. */
export const AsignacionesApi = {
  /**
   * Servicios de la sede con marca de si los presta ese profesional.
   * @returns cada servicio con `asignado` y su `asignacionId`.
   */
  porProfesional: (sedeId: number, profesionalId: number, language = "es") =>
    http.get<ApiServicioAsignable[]>(
      EP.serviciosAsignables(sedeId, profesionalId) + qs({ language })
    ),

  /** POST — asigna un servicio a un profesional en una sede. */
  asignar: (dto: CreateServiceSedeProfesionalDto) =>
    http.post<{ id: number }>(EP.serviceSedeProfesional, dto),

  /**
   * PATCH — ajustes de esa asignación: minutos extra que se bloquean tras
   * cada cita y si el servicio puede continuar otro día.
   */
  actualizar: (asignacionId: number, dto: UpdateServiceSedeProfesionalDto) =>
    http.patch<{ id: number }>(EP.serviceSedeProfesionalById(asignacionId), dto),

  /** DELETE — quita la asignación por su id (el `asignacionId`). */
  quitar: (asignacionId: number) =>
    http.delete(EP.serviceSedeProfesionalById(asignacionId)),
};

/* ── ClientManagementModule ─────────────────────────────── */
export const ClientsApi = {
  /**
   * GET /clients — clientes finales, paginados y ya filtrados por
   * role CLIENT en el servidor.
   * @param params `name` y `email` filtran por separado; combinados
   *   se aplican con AND, no con OR.
   */
  list: (params: ClientListParams = {}) =>
    http.get<ApiClientsPage>(EP.clients + qs({ ...params })),

  findOne: (id: number) => http.get<ApiClient>(EP.clientById(id)),

  /**
   * POST /clients — alta manual. El backend la vincula al negocio de
   * quien la crea, así que aparece en su listado sin esperar a su
   * primera cita.
   */
  create: (dto: CreateClientDto) => http.post<ApiClient>(EP.clients, dto),

  /** POST /clients/search { email } — coincidencia exacta; 404 si no existe. */
  search: (email: string) => http.post<ApiClient>(EP.clientsSearch, { email }),

  /** PATCH /clients/:id — UpdateClientDto (nombre, teléfono, correo, país…). */
  update: (id: number, data: ClientUpdatePayload) =>
    http.patch<ApiClient>(EP.clientById(id), data),

  /**
   * PATCH /clients/:id/password — un administrador fija la contraseña
   * nueva; no se pide la anterior porque no la conoce.
   */
  changePassword: (id: number, password: string) =>
    http.patch<{ message: string }>(EP.clientPassword(id), { password }),

  /**
   * DELETE /clients/:id — baja de la cuenta. El backend responde con
   * `mode`: `deleted` si borró la ficha y `anonymized` si el cliente
   * tenía historial y solo se anonimizaron sus datos.
   */
  remove: (id: number) => http.delete<ApiClientDeleteResult>(EP.clientById(id)),
};

/* ── EmpresaModule ──────────────────────────────────────── */
/* ── PaisModule — catálogo de países (España y Colombia) ─────
   Público, sin sesión: el alta de un negocio tiene que elegir país
   antes de que exista la cuenta. Dentro del panel lo pide una sola vez
   RegionContext, que es quien reparte la configuración del negocio con
   el que se ha entrado; las pantallas no lo llaman. */
export const PaisesApi = {
  /** GET /paises — el catálogo completo, en el orden que da el backend. */
  listar: () => http.get<ApiPais[]>(EP.paises),
};

export const EmpresasApi = {
  /** POST /empresas/registro — alta desde la web. Devuelve { user, token }. */
  /* reCAPTCHA obligatorio en el backend (solo existe en la web) */
  registrar: async (dto: RegistroNegocioDto) =>
    http.post<LoginResponse>(EP.registroNegocio, dto, await cabecerasRecaptcha("registro_negocio")),

  /** GET /empresas/:id/plan — plan del negocio y estado de su prueba. */
  plan: (id: number) => http.get<ApiEstadoPlan>(EP.empresaPlan(id)),

  /** POST /empresas/:id/prueba — regala la prueba de Pro (una sola vez).
   *  Cuántos días dura lo decide DIAS_DE_PRUEBA del backend, y hoy el
   *  backend la rechaza entera porque PRO_SE_OFRECE está en false. */
  activarPrueba: (id: number) => http.post<ApiEstadoPlan>(EP.empresaPrueba(id)),

  /** PATCH /empresas/:id/plan — lo cambia el superadmin cuando cobra. */
  cambiarPlan: (id: number, plan: "FREE" | "PRO") =>
    http.patch<ApiEstadoPlan>(EP.empresaPlan(id), { plan }),

  /** PATCH /empresas/:id/platino — el superadmin activa o quita Bookmy
   *  Platino. `hasta` (AAAA-MM-DD) es opcional: sin fecha, hasta que se quite. */
  cambiarPlatino: (id: number, activo: boolean, hasta?: string) =>
    http.patch<ApiEstadoPlan>(EP.empresaPlatino(id), { activo, ...(hasta ? { hasta } : {}) }),

  findAll: () => http.get<ApiEmpresa[]>(EP.empresas),
  findOne: (id: number) => http.get<ApiEmpresa>(EP.empresaById(id)),
  /** Colores del panel del negocio (null = los de Bookmy). */
  tema: (id: number, color: string | null) => http.patch<{ id: number; temaPanel: { color?: string } | null }>(EP.empresaTema(id), { color }),
  create: (data: { nombre: string; descripcion?: string; telefono?: string; email?: string }) =>
    http.post<ApiEmpresa>(EP.empresas, data),
  update: (id: number, data: Partial<ApiEmpresa>) => http.patch<ApiEmpresa>(EP.empresaById(id), data),
  /** POST /empresas en multipart: todos los datos más el logo (campo "logo"). */
  crearForm: (form: FormData) => http.postForm<ApiEmpresa>(EP.empresas, form),
  /** PATCH /empresas/:id en multipart; solo cambia los campos enviados. */
  actualizarForm: (id: number, form: FormData) => http.patchForm<ApiEmpresa>(EP.empresaById(id), form),
  /** PATCH /empresas/:id/bloquear — corta el acceso de sus admins y las reservas. */
  bloquear: (id: number, motivo?: string) =>
    http.patch<ApiEmpresa>(EP.empresaBloquear(id), motivo?.trim() ? { motivo: motivo.trim() } : {}),
  /** PATCH /empresas/:id/desbloquear — devuelve el acceso. */
  desbloquear: (id: number) => http.patch<ApiEmpresa>(EP.empresaDesbloquear(id)),
  /** DELETE /empresas/:id — solo SUPER_ADMIN; el resto recibe 403. */
  remove: (id: number) => http.delete(EP.empresaById(id)),

  /**
   * Monitoreo manual de Bookmy CRM Pro: no hay cobro automático todavía
   * (PlanService.PRO_SE_OFRECE), así que el SUPER_ADMIN carga cada
   * vencimiento a mano y el backend avisa por email cuando se pasa la fecha.
   */
  planPagos: {
    /** GET /empresas/plan-pagos?estado&page&limit — oversight global. */
    listarTodas: (params?: { estado?: ApiEstadoPagoPlan; page?: number; limit?: number }) =>
      http.get<ApiEmpresaPlanPagosPage>(EP.planPagosTodos + qs(params as Record<string, string | number | undefined>)),
    resumen: () => http.get<ApiEmpresaPlanPagosResumen>(EP.planPagosResumen),
    /** PATCH /empresas/plan-pagos/:id/marcar-pagado */
    marcarPagado: (pagoId: number, metodo?: string) => http.patch<ApiEmpresaPlanPago>(EP.planPagoMarcarPagado(pagoId), metodo ? { metodo } : {}),
    /** POST /empresas/:id/plan-pagos — registra un cobro para una empresa. */
    crear: (empresaId: number, data: { monto: number; vence: string; moneda?: string; metodo?: string }) =>
      http.post<ApiEmpresaPlanPago>(EP.empresaPlanPagosCrear(empresaId), data),
    /** GET /empresas/:id/plan-pagos — de una sola empresa. */
    listarDeEmpresa: (empresaId: number) =>
      http.get<ApiEmpresaPlanPago[]>(EP.empresaPlanPagos(empresaId)),
  },

  /** Cómo cobra online el negocio (Wise o banco). Lo carga su dueño en
      Configuración, una vez; el backend hace upsert. */
  cuentaPago: {
    /** GET /empresas/:id/cuenta-pago — null si todavía no la cargó. */
    obtener: (empresaId: number) =>
      http.get<ApiEmpresaCuentaPago | null>(EP.empresaCuentaPago(empresaId)),
    guardar: (
      empresaId: number,
      data: {
        metodo: ApiMetodoCobroOnline;
        wiseEmail?: string;
        bancoTitular?: string;
        bancoNumero?: string;
        bancoTipoCuenta?: string;
        bancoCodigo?: string;
        titularDocumentoTipo?: string;
        titularDocumentoNumero?: string;
        titularTelefono?: string;
        titularDireccion?: string;
        titularCiudad?: string;
        titularCodigoPostal?: string;
      },
    ) => http.post<ApiEmpresaCuentaPago>(EP.empresaCuentaPago(empresaId), data),
    /** Bancos de Wise para la moneda; [] si Wise aún no tiene credenciales. */
    bancos: (moneda = "COP") =>
      http.get<ApiBancoWise[]>(EP.cuentaPagoBancos + qs({ moneda })),
  },
};

/* ── Verificación del negocio (KYC) ─────────────────────────
   Manual: el negocio sube su documentación y el superadmin aprueba o
   rechaza. No bloquea nada mientras tanto. */
export const KycApi = {
  /** GET /empresas/:id/kyc — el dueño de esa empresa o el superadmin. */
  estado: (empresaId: number) => http.get<ApiEmpresaKyc>(EP.empresaKyc(empresaId)),

  /** POST /empresas/:id/kyc (multipart) — lo que no se mande se conserva. */
  enviar: (empresaId: number, form: FormData) =>
    http.postForm<ApiEmpresaKyc>(EP.empresaKyc(empresaId), form),

  /** GET /empresas/kyc/pendientes — cola del superadmin. */
  pendientes: () => http.get<ApiKycPendiente[]>(EP.kycPendientes),

  aprobar: (empresaId: number) =>
    http.patch<ApiEmpresaKyc>(EP.empresaKycAprobar(empresaId)),

  /** PATCH { motivo } — el negocio lo ve y puede volver a enviarla. */
  rechazar: (empresaId: number, motivo: string) =>
    http.patch<ApiEmpresaKyc>(EP.empresaKycRechazar(empresaId), { motivo }),
};

/* ── SedeModule ─────────────────────────────────────────── */
export const SedesApi = {
  findAll: () => http.get<ApiSede[]>(EP.sedes),
  /** GET /sedes/empresa/:empresaId — sedes de una empresa (tenant) */
  findByEmpresa: (empresaId: number) => http.get<ApiSede[]>(EP.sedesByEmpresa(empresaId)),
  findOne: (id: number) => http.get<ApiSede>(EP.sedeById(id)),
  /** POST /sedes. Los campos geográficos los rellena Google Places en el alta. */
  create: (data: {
    nombre: string; direccion: string; telefono?: string; empresaId: number;
    pais?: string; provincia?: string; municipio?: string; localidad?: string;
    latitud?: number; longitud?: number;
  }) =>
    http.post<ApiSede>(EP.sedes, data),
  update: (id: number, data: Partial<ApiSede>) => http.patch<ApiSede>(EP.sedeById(id), data),
  remove: (id: number) => http.delete(EP.sedeById(id)),
};

/* ── ProfesionalModule ──────────────────────────────────── */
export const ProfesionalesApi = {
  findAll: () => http.get<ApiProfesional[]>(EP.profesionales),
  /** GET /profesionales/by-sede/:sedeId — para el flujo de agendado */
  findBySede: (sedeId: number) => http.get<ApiProfesional[]>(EP.profesionalesBySede(sedeId)),
  /** Mismo endpoint, tipado con los servicios que presta cada uno (para reasignar citas). */
  bySedeConServicios: (sedeId: number, lang = "es") =>
    http.get<ApiProfesionalDeSede[]>(EP.profesionalesBySede(sedeId) + qs({ lang })),
  /** GET /profesionales/:id/detalle?lang= — profesional + sede + servicios
      (fuente única del paso de selección de servicio en reservas) */
  detalle: (id: number, lang: string) =>
    http.get<ApiProfesionalDetalle>(EP.profesionalDetalle(id) + qs({ lang })),
  /** POST /profesionales — `password` es obligatorio (login de
      profesionales, rol EMPLOYEE): el backend genera el correo de
      acceso solo (nombre@empresa.com) y lo devuelve en `acceso.email`. */
  create: (data: { nombre: string; phone: string; sedeId: number; biografia?: string; password: string; emailPersonal?: string }) =>
    http.post<ApiProfesionalCreateResponse>(EP.profesionales, data),
  /** PATCH /profesionales/:id — edición y vínculo con su usuario (user_id) */
  update: (id: number, data: Partial<ApiProfesional>) =>
    http.patch<ApiProfesional>(EP.profesionalById(id), data),
  remove: (id: number) => http.delete(EP.profesionalById(id)),
  /** PATCH /profesionales/:id/vincular-acceso — da acceso al panel a un
      profesional viejo que aún no tenía login (acceso.tieneAcceso === false). */
  vincularAcceso: (id: number, data: { email: string; password: string }) =>
    http.patch<ApiProfesionalAcceso>(EP.profesionalVincularAcceso(id), data),
  /** PATCH /profesionales/:id/acceso — cambia correo y/o contraseña de
      uno que ya tiene login (acceso.tieneAcceso === true). Ambos campos
      son opcionales: se manda solo lo que cambió. */
  cambiarAcceso: (id: number, data: { email?: string; password?: string }) =>
    http.patch<ApiProfesionalAcceso>(EP.profesionalAcceso(id), data),
};

/* ── ServiceModule ──────────────────────────────────────── */
export const ServicesApi = {
  /** GET /services?language=es — el backend resuelve la traducción
      y devuelve { id, name, description, prices, sedes, imagenes } */
  findAll: (language: string) => http.get<ApiService[]>(EP.services + qs({ language })),
  /** GET /services/:id?language= */
  findOne: (id: number, language: string) =>
    http.get<ApiService>(EP.serviceById(id) + qs({ language })),
  /** GET /services/category/:id?language= */
  findByCategory: (categoryId: number, language: string) =>
    http.get<ApiService[]>(EP.servicesByCategory(categoryId) + qs({ language })),
  /** GET /services/by-sede/:sedeId?language= — servicios ofrecidos
      en una sede (tabla service_sede_profesional) */
  findBySede: (sedeId: number, language: string) =>
    http.get<ApiService[]>(EP.servicesBySede(sedeId) + qs({ language })),
};

/* ── AppointmentModule (citas) ──────────────────────────── */
export const AppointmentsApi = {
  /**
   * GET /appointments?sedeId&page&limit — el backend devuelve
   * `{ items, pagination }` (appointment.service.ts:findAll).
   * @param params Filtros de sede y paginación.
   * @returns Página de citas con sede, servicio, profesional y usuario.
   */
  findAll: (params?: { sedeId?: number; page?: number; limit?: number }) =>
    http.get<Paginated<ApiAppointment>>(EP.appointments + qs(params)),
  /** GET /appointments/branches/:sedeId/latest?limit */
  latestBySede: (sedeId: number, limit = 5) =>
    http.get<ApiAppointment[]>(EP.appointmentsLatest(sedeId) + qs({ limit })),
  /** GET /appointments/calendar?sedeId&fechaInicio&fechaFin */
  calendar: (sedeId: number, fechaInicio?: string, fechaFin?: string) =>
    http.get<ApiAppointment[]>(EP.appointmentsCalendar + qs({ sedeId, fechaInicio, fechaFin })),
  /** POST /appointments — CreateAppointmentDto exacto del backend */
  create: (dto: CreateAppointmentDto) => http.post<ApiAppointment>(EP.appointments, dto),
  /**
   * POST /appointments/con-continuacion — mismo payload que create(), para
   * cuando el servicio no entra completo antes del cierre y se parte en dos
   * días. Devuelve { parte1, parte2 } o, si ya no hace falta partir, una
   * cita normal.
   */
  createConContinuacion: (dto: CreateAppointmentDto) =>
    http.post<ApiConContinuacion>(EP.appointmentsConContinuacion, dto),
  cancel: (id: number) => http.patch<ApiAppointment>(EP.appointmentCancel(id)),
  /**
   * PATCH /appointments/:id — cambia el estado de la cita.
   * `UpdateAppointmentDto` es un PartialType de CreateAppointmentDto, que ya
   * declara `estado?: AppointmentStatus`, así que mandar solo ese campo pasa
   * el ValidationPipe (whitelist + forbidNonWhitelisted).
   * Para CANCELLED conviene `cancel()`, que además libera la franja.
   */
  cambiarEstado: (id: number, estado: ApiAppointmentStatus) =>
    http.patch<ApiAppointment>(EP.appointmentById(id), { estado }),
  /** PATCH /appointments/:id/observacion-espera */
  observacionEspera: (id: number, observacionEspera: string | null) =>
    http.patch<ApiAppointment>(EP.appointmentObservacionEspera(id), { observacionEspera }),
  /**
   * PATCH /appointments/:id/reschedule — nueva franja horaria.
   * ⚠️ El formato NO es el de POST /appointments: aquí la fecha y las horas
   * viajan por separado (RescheduleAppointmentDto valida `horaInicio` y
   * `horaFin` con @Matches(/^HH:mm:ss$/), así que un ISO completo da 400).
   * La duración resultante debe coincidir con la de la cita original.
   * @param dto fecha "YYYY-MM-DD" · horaInicio/horaFin "HH:mm:ss".
   */
  reschedule: (
    id: number,
    dto: { fecha: string; horaInicio: string; horaFin?: string; motivo?: string },
  ) => http.patch<ApiAppointment>(EP.appointmentReschedule(id), dto),
  /**
   * PATCH /appointments/:id/extend — la cita en curso necesita más minutos.
   * EXTENDED si el tramo extra estaba libre (ya aplicado); CONFLICT si choca
   * con otra reserva del mismo profesional (no cambia nada y devuelve las
   * opciones para resolverla). 403 si quien llama no gestiona esa cita.
   * @param dto extraMinutes entre 1 y 240.
   */
  extend: (id: number, dto: { extraMinutes: number; motivo?: string }) =>
    http.patch<ApiExtendResult>(EP.appointmentExtend(id), dto),
  /**
   * PATCH /appointments/:id/reassign — mueve la cita a otro especialista.
   * 400 si no ofrece ese servicio en la sede o ya está ocupado a esa hora.
   */
  reassign: (id: number, dto: { nuevoProfesionalId: number; motivo?: string }) =>
    http.patch<ApiAppointment>(EP.appointmentReassign(id), dto),
  /** GET /appointments/:id — obtiene una cita con todos los detalles */
  findOne: (id: number) => http.get<ApiAppointment>(EP.appointmentById(id)),
  remove: (id: number) => http.delete(EP.appointmentById(id)),
};

/* ── ResenaModule ───────────────────────────────────────── */
export const ResenasApi = {
  findAll: () => http.get<ApiResena[]>(EP.resenas),
  bySede: (sedeId: number) => http.get<ApiResena[]>(EP.resenasBySede(sedeId)),
  /**
   * PATCH /resenas/:id/aprobar — publica o rechaza una reseña.
   * ⚠️ El cuerpo { aprobado } es OBLIGATORIO: sin él, el backend
   * respondía 500 al leer body.aprobado sobre undefined.
   * @param aprobado true publica la reseña, false la rechaza.
   */
  aprobar: (id: number, aprobado = true) =>
    http.patch<ApiResena>(EP.resenaAprobar(id), { aprobado }),

  /** DELETE /resenas/:id — borrado definitivo; responde 204 sin cuerpo. */
  remove: (id: number) => http.delete<void>(EP.resenaById(id)),
};

/** Tope de FilesInterceptor('imagenes', 10) en service.controller.ts */
export const MAX_ARCHIVOS_SERVICIO = 10;

/** Arma el FormData de create/update con imágenes: los campos que en JSON
    son array/objeto (translations, prices, sedeIds) viajan serializados
    porque en multipart todo es texto — ver nota del backend. */
function servicioFormData(
  dto: CreateServiceDto | UpdateServiceDto,
  files: File[],
): FormData {
  const form = new FormData();
  if (dto.categoryId != null) form.append("categoryId", String(dto.categoryId));
  if (dto.translations) form.append("translations", JSON.stringify(dto.translations));
  if (dto.prices) form.append("prices", JSON.stringify(dto.prices));
  if (dto.sedeIds) form.append("sedeIds", JSON.stringify(dto.sedeIds));
  files.slice(0, MAX_ARCHIVOS_SERVICIO).forEach((f) => form.append("imagenes", f, f.name));
  return form;
}

/* ── ServiceModule (escritura) ──────────────────────────── */
export const ServicesWriteApi = {
  /**
   * POST /services — crea el servicio con traducciones y precios
   * tal como exige CreateServiceDto (whitelist del ValidationPipe).
   * @param dto categoryId + translations[] + prices[].
   */
  create: (dto: CreateServiceDto) => http.post<ApiService>(EP.services, dto),
  /** POST /services (multipart) — igual que create(), pero con hasta
      MAX_ARCHIVOS_SERVICIO imágenes en el campo "imagenes". */
  createConImagenes: (dto: CreateServiceDto, files: File[]) =>
    http.postForm<ApiService>(EP.services, servicioFormData(dto, files)),
  /** PUT /services/:id — actualiza solo los campos enviados. */
  update: (id: number, dto: UpdateServiceDto) => http.put<ApiService>(EP.serviceById(id), dto),
  /** PUT /services/:id (multipart) — las imágenes nuevas se SUMAN a la
      galería existente, no la reemplazan. */
  updateConImagenes: (id: number, dto: UpdateServiceDto, files: File[]) =>
    http.putForm<ApiService>(EP.serviceById(id), servicioFormData(dto, files)),
  /** DELETE /services/:id — elimina servicio, traducciones, precios e
      imágenes (el backend limpia disco/SFTP solo). */
  remove: (id: number) => http.delete(EP.serviceById(id)),
};

/* ── CategoryModule ─────────────────────────────────────── */
export const CategoriesApi = {
  /**
   * GET /categories?language= — categorías con su traducción resuelta.
   * @param language Código ISO 639-1 ("es" | "en").
   */
  findAll: (language: string) => http.get<ApiCategory[]>(EP.categories + qs({ language })),
};

/* ── ChatMessageModule (REST) ───────────────────────────── */
export const ChatApi = {
  /**
   * GET /ChatMessage/contacts/:userId — contactos del usuario.
   * @param userId Id del usuario dueño de la lista.
   */
  contacts: (userId: number) => http.get<ApiChatContact[]>(EP.chatContacts(userId)),
  /**
   * GET /ChatMessage/messages/:a/:b — conversación entre dos usuarios.
   */
  conversation: (userA: number, userB: number) =>
    http.get<ApiChatMessage[]>(EP.chatMessages(userA, userB)),
  /**
   * POST /ChatMessage/messages — envía un mensaje (SendMessageDto).
   */
  send: (dto: SendMessageDto) => http.post<ApiChatMessage>(EP.chatSend, dto),
  /** POST /ChatMessage/conversations/:contactId/read — marca leída la
      conversación con ese contacto. (messages/read exige el id de cada
      mensaje: con { userId, contactId } no marcaba nada.) */
  markRead: (data: { userId: number; contactId: number }) =>
    http.post<{ count: number }>(EP.chatReadConversacion(data.contactId)),
  /**
   * POST /ChatMessage/upload — sube un adjunto (imagen o PDF, máx. 10MB).
   * El servidor comprime las imágenes automáticamente.
   */
  upload: (file: File | Blob) => {
    const form = new FormData();
    form.append("file", file);
    return http.postForm<ApiChatUploadResponse>(EP.chatUpload, form);
  },
  /**
   * POST /ChatMessage/upload-audio — sube una nota de voz (máx. 10MB).
   * Endpoint distinto al de imágenes/PDF: solo acepta tipos de audio.
   */
  uploadAudio: (file: File | Blob) => {
    const form = new FormData();
    form.append("file", file, file instanceof File ? file.name : "nota-de-voz.webm");
    return http.postForm<ApiChatUploadAudioResponse>(EP.chatUploadAudio, form);
  },
};

/* ── PaymentModule ──────────────────────────────────────── */
export const PaymentsApi = {
  findAll: () => http.get<ApiPayment[]>(EP.payments),
  /**
   * GET /payments/filter?userId=&sedeId= — ambos opcionales e independientes.
   * ⚠️ El backend no valida token/rol en este endpoint: quien llama es
   * responsable de decidir qué userId/sedeId mandar según la sesión.
   */
  filter: (params: { userId?: number; sedeId?: number } = {}) =>
    http.get<ApiPaymentFiltered[]>(EP.paymentsFilter + qs({ userId: params.userId, sedeId: params.sedeId })),
  confirm: (id: number) => http.patch<ApiPayment>(EP.paymentConfirm(id)),
  /** Pendiente → Pagado (el negocio ya cobró). */
  marcarPagado: (id: number) => http.patch<ApiPayment>(EP.paymentMarcarPagado(id)),
  cancel: (id: number, data?: { reason?: string }) => http.patch<ApiPayment>(EP.paymentCancel(id), data),
  /** Pasa un ticket a factura (consecutivo del negocio). */
  facturar: (id: number) => http.patch<ApiPayment>(EP.paymentFacturar(id)),
  /** Cobro de algo que no está en el catálogo. */
  cobroOtro: (data: {
    sedeId: number; userId: number; profesionalId: number; concepto: string; precio: number;
    fecha: string; hora: string; duracion?: number; metodo: "CASH" | "CARD";
  }) => http.post<ApiPayment>(EP.paymentOtro, data),
  /** Historial del pago, del más antiguo al más reciente. */
  eventos: (id: number) => http.get<ApiPaymentEvent[]>(EP.paymentEventos(id)),
  /** Transferencias a la cuenta Wise de Bookmy que esperan confirmación (SUPER_ADMIN). */
  wisePendientes: () => http.get<ApiTransferenciaWisePendiente[]>(EP.paymentsWisePendientes),
  /** Bookmy vio la transferencia en Wise: el pago queda PAID y se liquida al negocio. */
  confirmarWise: (id: number) => http.patch<ApiPayment>(EP.paymentConfirmWise(id)),

  /* ── Adicionales de factura ── */
  /** GET /payments/:id/items */
  items: (id: number) => http.get<ApiPaymentItem[]>(EP.paymentItems(id)),
  /** POST /payments/:id/items — devuelve la factura con el total ya recalculado.
      `moneda` solo si este adicional se cobró en una distinta a la del negocio. */
  addItem: (id: number, data: { concepto: string; cantidad: number; precioUnitario: number; moneda?: string }) =>
    http.post<ApiPayment>(EP.paymentItems(id), data),
  /** DELETE /payments/items/:itemId — devuelve la factura con el total recalculado. */
  removeItem: (itemId: number) => http.delete<ApiPayment>(EP.paymentItemById(itemId)),
};

/* ── FestivoModule ───────────────────────────────────────── */
/* ── EstadisticasModule ──────────────────────────────────── */
export const EstadisticasApi = {
  /** 2.9 — empresas con más reservas. Excluye canceladas y no-show. */
  empresas: (f: EstadisticasFiltro = {}) =>
    http.get<ApiRankingReservas[]>(EP.estEmpresas + qs(f as Record<string, string | number | undefined>)),
  /** 2.10 — servicios con más reservas. */
  servicios: (f: EstadisticasFiltro = {}) =>
    http.get<ApiRankingReservas[]>(EP.estServicios + qs(f as Record<string, string | number | undefined>)),
  /** 2.15 — reservas e ingresos por empleado. */
  empleados: (f: EstadisticasFiltro = {}) =>
    http.get<ApiRankingEmpleado[]>(EP.estEmpleados + qs(f as Record<string, string | number | undefined>)),
  /** 2.8 — ciudades con más usuarios. */
  ciudades: (f: EstadisticasFiltro = {}) =>
    http.get<ApiRankingCiudad[]>(EP.estCiudades + qs(f as Record<string, string | number | undefined>)),
  /** 2.2-2.5 y 2.7 — lo más visto de cada tipo. */
  masVistos: (
    tipo: "EMPRESA" | "SEDE" | "SERVICIO" | "PROFESIONAL" | "CATEGORIA",
    f: EstadisticasFiltro = {},
  ) => http.get<ApiRankingVistas[]>(EP.estMasVistos(tipo) + qs(f as Record<string, string | number | undefined>)),
};

/**
 * Copia de seguridad de la base (solo SUPER_ADMIN). El volcado lleva los
 * datos de todas las empresas, así que el backend no lo deja en ninguna URL
 * pública: se descarga por una petición autenticada.
 */
export const BackupApi = {
  resumen: () => http.get<ApiResumenBackup>(EP.backupResumen),
  /**
   * `sql` es la copia de verdad: se restaura con psql sobre el esquema que
   * crean las migraciones. `json` sirve para mirar o migrar los datos.
   */
  descargar: (formato: "sql" | "json" = "sql") =>
    http.download(EP.backup + qs({ formato })),
};

export const FestivosApi = {
  /**
   * GET /festivos?anio=&sedeId=&empresaId= — nacionales + los de su comunidad
   * + los de su municipio. Con `empresaId` devuelve los de TODAS las sedes de
   * la empresa, que es lo que necesita el calendario del dueño: sin sede fija
   * solo llegaban los nacionales y no se veía ninguna marca autonómica.
   */
  findAll: (params: { anio?: number; sedeId?: number; empresaId?: number } = {}) =>
    http.get<ApiFestivo[]>(EP.festivos + qs(params)),

  /**
   * GET /festivos/contexto?sedeId=|empresaId= — el país, la región y el
   * municipio que el backend está aplicando. El calendario lo muestra: así
   * se ve de dónde salen los festivos y cuándo una sede no tiene municipio.
   */
  contexto: (params: { sedeId?: number; empresaId?: number } = {}) =>
    http.get<ApiContextoFestivos>(EP.festivosContexto + qs(params)),

  /**
   * POST /festivos/sincronizar { anio } — baja el calendario oficial completo
   * (nacional + 19 comunidades) de calendariosnacionales.com y lo guarda.
   * Solo SUPER_ADMIN; se corre una vez al año cuando sale el calendario.
   */
  sincronizar: (anio: number) =>
    http.post<ApiSincronizacionFestivos>(EP.festivosSincronizar, { anio }),
  /** Todos los países que usan los negocios (España y Colombia con su API; el resto, Nager.Date). */
  sincronizarTodos: (anio: number) =>
    http.post<{ anio: number; resultados: { pais: string; ok: boolean; nacionales?: number; error?: string }[] }>(
      EP.festivosSincronizarTodos, { anio }
    ),

  /* ── Festivos locales (los del municipio) ──────────────────
     La sincronización solo trae nacionales y regionales; los patronos de
     cada pueblo, que son los que cambian de Benalmádena a Marbella, se
     cargan a mano. Solo SUPER_ADMIN. */
  locales: (anio?: number, pais?: string) =>
    http.get<ApiFestivo[]>(EP.festivosLocales + qs({ anio, pais })),

  crearLocal: (dto: CrearFestivoLocalDto) =>
    http.post<ApiFestivo>(EP.festivoLocal, dto),

  borrarLocal: (id: number) => http.delete<void>(EP.festivoLocalById(id)),
};

/* ── Subida de imágenes ─────────────────────────────────────
   Cada endpoint espera un nombre de campo DISTINTO (fotoPerfil,
   imagen, logo, image, imagenes) y casi todos son PATCH. Todos
   devuelven la entidad actualizada con la nueva ruta, que llega
   relativa ("uploads/…") y se resuelve con fotoUrl().

   Ojo: el backend no limita tamaño ni tipo en estos endpoints
   (a diferencia del chat y de los gastos), así que la validación
   del lado del cliente es la única que hay. */
/** Tope de FilesInterceptor('imagenes', 10) en sede.controller.ts */
export const MAX_ARCHIVOS_SEDE = 10;

const formData = (campo: string, file: File): FormData => {
  const form = new FormData();
  form.append(campo, file, file.name);
  return form;
};

export const ImagenesApi = {
  /** PATCH /auth/users/:id/foto — campo "fotoPerfil". */
  usuario: (userId: number, file: File) =>
    http.patchForm<ApiUser>(EP.userFoto(userId), formData("fotoPerfil", file)),

  /** PATCH /profesionales/:id/imagen — campo "imagen". */
  profesional: (id: number, file: File) =>
    http.patchForm<ApiProfesional>(EP.profesionalImagen(id), formData("imagen", file)),

  /** PATCH /profesionales/:id/hoja-vida — campo "hojaVida" (PDF/Word, hasta 10MB). */
  profesionalHojaVida: (id: number, file: File) =>
    http.patchForm<ApiProfesional>(EP.profesionalHojaVida(id), formData("hojaVida", file)),

  /** PATCH /empresas/:id/logo — campo "logo". */
  empresaLogo: (id: number, file: File) =>
    http.patchForm<ApiEmpresa>(EP.empresaLogo(id), formData("logo", file)),
  /** PATCH /empresas/:id/banner — campo "banner" (portada del negocio). */
  empresaBanner: (id: number, file: File) =>
    http.patchForm<ApiEmpresa>(EP.empresaBanner(id), formData("banner", file)),
  /** DELETE /empresas/:id/banner — quita la portada. */
  quitarEmpresaBanner: (id: number) => http.delete<ApiEmpresa>(EP.empresaBanner(id)),

  /** PATCH /categories/:id/image — campo "image". */
  categoria: (id: number, file: File) =>
    http.patchForm<ApiCategory>(EP.categoryImage(id), formData("image", file)),

  /** POST /sedes/:id/imagen — añade UNA imagen a sede.imagenes. */
  sede: (id: number, file: File) =>
    http.postForm<ApiSede>(EP.sedeImagen(id), formData("imagen", file)),

  /** POST /sedes/:id/imagenes — varias de una vez. Tope del backend: 10. */
  sedeVarias: (id: number, files: File[]) => {
    const form = new FormData();
    files.slice(0, MAX_ARCHIVOS_SEDE).forEach((f) => form.append("imagenes", f, f.name));
    return http.postForm<ApiSede>(EP.sedeImagenes(id), form);
  },

  /** POST /sedes/:id/galeria — tabla Galeria, distinta de sede.imagenes. */
  sedeGaleria: (id: number, files: File[]) => {
    const form = new FormData();
    files.slice(0, MAX_ARCHIVOS_SEDE).forEach((f) => form.append("imagenes", f, f.name));
    return http.postForm<unknown>(EP.sedeGaleria(id), form);
  },

  /** DELETE /sedes/:id/imagenes — el cuerpo lleva las rutas a quitar. */
  borrarSedeImagenes: (id: number, imagenes: string[]) =>
    http.delete<ApiSede>(EP.sedeImagenes(id), { imagenes }),

  /** PUT /sedes/:id/imagenes/:index — reemplaza la imagen de esa posición. */
  reemplazarSedeImagen: (id: number, index: number, file: File) =>
    http.putForm<ApiSede>(EP.sedeImagenPorIndice(id, index), formData("imagen", file)),

  /** POST /services/:id/imagen — añade UNA imagen a service.imagenes. */
  servicio: (id: number, file: File) =>
    http.postForm<ApiService>(EP.serviceImagen(id), formData("imagen", file)),

  /** POST /services/:id/imagenes — varias de una vez. Tope: MAX_ARCHIVOS_SERVICIO. */
  servicioVarias: (id: number, files: File[]) => {
    const form = new FormData();
    files.slice(0, MAX_ARCHIVOS_SERVICIO).forEach((f) => form.append("imagenes", f, f.name));
    return http.postForm<ApiService>(EP.serviceImagenes(id), form);
  },

  /** DELETE /services/:id/imagenes — borra por ruta (y el archivo físico). */
  borrarServicioImagenes: (id: number, imagenes: string[]) =>
    http.delete<ApiService>(EP.serviceImagenes(id), { imagenes }),

  /** PUT /services/:id/imagenes/:index — reemplaza la imagen de esa posición. */
  reemplazarServicioImagen: (id: number, index: number, file: File) =>
    http.putForm<ApiService>(EP.serviceImagenPorIndice(id, index), formData("imagen", file)),
};

/* ── Disponibilidad ─────────────────────────────────────── */
export const DisponibilidadApi = {
  /**
   * GET /horario-sede?sedeId= — horario semanal de la sede.
   * Tiene prioridad sobre el JSON `sede.horario`; hoy la tabla está
   * vacía en producción, así que lo normal es recibir [].
   */
  horarioSede: (sedeId: number) =>
    http.get<ApiHorarioSede[]>(EP.horarioSede + qs({ sedeId })),

  /* Escritura del horario semanal. El backend da prioridad a esta tabla
     sobre el JSON `sede.horario`, así que la pantalla de la sede tiene que
     escribir aquí: si solo guardara el JSON, el cambio no tendría efecto
     en las sedes que ya tienen filas. */
  crearHorario: (dto: {
    sedeId: number; diaSemana: number; horaApertura: string; horaCierre: string; activo: boolean;
  }) => http.post<ApiHorarioSede>(EP.horarioSede, dto),
  actualizarHorario: (id: number, dto: {
    horaApertura?: string; horaCierre?: string; activo?: boolean;
  }) => http.put<ApiHorarioSede>(`${EP.horarioSede}/${id}`, dto),
  borrarHorario: (id: number) => http.delete<void>(`${EP.horarioSede}/${id}`),

  /** GET /dia-cerrado-sede?sedeId=&desde=&hasta= — cierres puntuales. */
  diasCerrados: (sedeId: number, desde?: string, hasta?: string) =>
    http.get<ApiDiaCerradoSede[]>(EP.diaCerradoSede + qs({ sedeId, desde, hasta })),

  /** GET /disponibilidad-profesional?profesionalId=&desde=&hasta= */
  profesional: (profesionalId: number, desde?: string, hasta?: string) =>
    http.get<ApiDisponibilidadProfesional[]>(
      EP.disponibilidadProfesional + qs({ profesionalId, desde, hasta })
    ),
};

/* ── GastoModule ────────────────────────────────────────── */
export const GastosApi = {
  /**
   * GET /gastos/filter?sedeId=&empresaId= — gastos del alcance del usuario.
   * A diferencia de /payments/filter, aquí el backend SÍ valida el token y
   * acota por rol: BRANCH_ADMIN ve solo su sede, COMPANY_ADMIN las de su
   * empresa y SUPER_ADMIN todas. Los parámetros solo afinan dentro de eso.
   * @param params Filtros opcionales dentro del alcance permitido.
   */
  filter: (params: { sedeId?: number; empresaId?: number } = {}) =>
    http.get<ApiGasto[]>(EP.gastosFilter + qs(params)),

  /** POST /gastos — CreateGastoDto exacto (el userId sale del token). */
  create: (dto: CreateGastoDto) => http.post<ApiGasto>(EP.gastos, dto),

  /** PATCH /gastos/:id — parcial; la sede no se puede cambiar. */
  update: (id: number, dto: UpdateGastoDto) => http.patch<ApiGasto>(EP.gastoById(id), dto),

  remove: (id: number) => http.delete(EP.gastoById(id)),

  /**
   * POST /gastos/upload — sube el comprobante y devuelve su URL pública.
   * Se llama ANTES de crear el gasto: el `fileUrl` resultante viaja como
   * `ticketUrl` en el CreateGastoDto. Imágenes (se comprimen) o PDF, 10MB.
   */
  upload: (file: File | Blob) => {
    const form = new FormData();
    form.append("file", file, file instanceof File ? file.name : "ticket");
    return http.postForm<ApiGastoUploadResponse>(EP.gastosUpload, form);
  },
};

/* ── CategoriaGastoModule ───────────────────────────────── */
export const CategoriasGastoApi = {
  /** GET /categorias-gasto — base (isBase) + las propias de la empresa. */
  findAll: () => http.get<ApiCategoriaGasto[]>(EP.categoriasGasto),

  /** POST /categorias-gasto — crea una propia; la empresa sale del token.
      Responde 403 si el usuario no tiene empresa asociada. */
  create: (nombre: string) => http.post<ApiCategoriaGasto>(EP.categoriasGasto, { nombre }),

  /** DELETE /categorias-gasto/:id — solo propias y sin gastos asociados. */
  remove: (id: number) => http.delete(EP.categoriaGastoById(id)),
};

/* ── NotificationsModule ────────────────────────────────────
   @Controller('notifications') — requiere JWT. Hoy solo BRANCH_ADMIN
   recibe (nueva reserva en su sede); el resto de roles simplemente
   ve la lista vacía. */
export const NotificationsApi = {
  /** GET /notifications?onlyUnread=&page=&limit= */
  findAll: (params?: { onlyUnread?: boolean; page?: number; limit?: number }) =>
    http.get<ApiNotificationsListResponse>(
      `${EP.notifications}${qs({
        onlyUnread: params?.onlyUnread ? "true" : undefined,
        page: params?.page,
        limit: params?.limit,
      })}`,
    ),

  unreadCount: () =>
    http.get<{ unreadCount: number }>(EP.notificationsUnreadCount),

  markAsRead: (id: number) =>
    http.patch<ApiNotification>(EP.notificationRead(id), {}),

  markAllAsRead: () =>
    http.patch<{ actualizadas: number }>(EP.notificationsReadAll, {}),
};

/* ── StockModule — @Controller('stock') ─────────────────────
   Catálogo de insumos de la empresa, existencias por sede y pedidos
   de reposición. Pasa por PlanProGuard además del guard de roles:
   mientras Pro esté apagado el backend responde 403 a todas estas
   rutas, así que quien llame tiene que contemplarlo.

   `empresaId` se manda siempre: el superadmin no es de ningún negocio
   y el backend se lo exige, y a una sesión de negocio se lo ignora y
   usa la del token (no hay forma de espiar el inventario ajeno). */
/** Tope de archivos por envío en POST /stock/insumos/:id/imagenes */
export const MAX_ARCHIVOS_INSUMO = 8;

export const StockApi = {
  /** GET /stock/insumos — catálogo activo, o con los archivados. */
  listarInsumos: (params: { empresaId?: number; archivados?: boolean } = {}) =>
    http.get<ApiInsumo[]>(
      EP.stockInsumos +
        qs({
          empresaId: params.empresaId,
          archivados: params.archivados ? "true" : undefined,
        }),
    ),

  /** POST /stock/insumos — 400 si el negocio ya tiene uno con ese nombre. */
  crearInsumo: (dto: CreateInsumoDto) => http.post<ApiInsumo>(EP.stockInsumos, dto),

  /** PATCH /stock/insumos/:id — solo cambia lo que se manda; `null` borra. */
  actualizarInsumo: (id: number, dto: UpdateInsumoDto) =>
    http.patch<ApiInsumo>(EP.stockInsumoById(id), dto),

  /** DELETE /stock/insumos/:id — lo archiva: las solicitudes antiguas
      lo citan y borrarlo dejaría huecos en el historial. */
  archivarInsumo: (id: number, empresaId?: number) =>
    http.delete<ApiInsumo>(EP.stockInsumoById(id) + qs({ empresaId })),

  /**
   * POST /stock/insumos/:id/imagenes — multipart, campo "imagenes" (JPG,
   * PNG, WEBP o GIF de hasta 10 MB). Las añade al final de la galería y
   * devuelve el insumo actualizado.
   */
  subirImagenes: (id: number, files: File[], empresaId?: number) => {
    const form = new FormData();
    files.slice(0, MAX_ARCHIVOS_INSUMO).forEach((f) => form.append("imagenes", f, f.name));
    /* empresaId (solo cuenta para el superadmin) va en el formulario, como
       los demás campos de un multipart, y repetido en la query, como en
       DELETE /stock/insumos/:id: el backend lo encuentra lo lea de donde lo lea. */
    if (empresaId != null) form.append("empresaId", String(empresaId));
    return http.postForm<ApiInsumo>(EP.stockInsumoImagenes(id) + qs({ empresaId }), form);
  },

  /** DELETE /stock/insumos/:id/imagenes — quita esas rutas de la galería
      (y el archivo, si lo guardó el backend). Devuelve el insumo. */
  borrarImagenes: (id: number, imagenes: string[], empresaId?: number) =>
    http.delete<ApiInsumo>(EP.stockInsumoImagenes(id), { imagenes, empresaId }),

  /** GET /stock/sede/:sedeId — una fila por insumo del catálogo. */
  stockDeSede: (sedeId: number, empresaId?: number) =>
    http.get<ApiStockSede[]>(EP.stockSede(sedeId) + qs({ empresaId })),

  /** PATCH /stock/sede/:sedeId/insumo/:insumoId — valores absolutos. */
  ajustarStock: (
    sedeId: number,
    insumoId: number,
    dto: { stock?: number; max?: number; empresaId?: number },
  ) => http.patch<ApiStockSede>(EP.stockSedeInsumo(sedeId, insumoId), dto),

  /** GET /stock/solicitudes — de la más reciente a la más antigua. */
  listarSolicitudes: (params: { empresaId?: number; sedeId?: number } = {}) =>
    http.get<ApiSolicitudInventario[]>(EP.stockSolicitudes + qs(params)),

  /** POST /stock/solicitudes — 400 si no va ninguna línea con cantidad. */
  crearSolicitud: (dto: CreateSolicitudInventarioDto) =>
    http.post<ApiSolicitudInventario>(EP.stockSolicitudes, dto),

  /** PATCH /stock/solicitudes/:id — aprobar suma las unidades al stock
      de la sede. Solo SUPER_ADMIN y COMPANY_ADMIN. */
  resolverSolicitud: (
    id: number,
    estado: "APROBADA" | "RECHAZADA",
    empresaId?: number,
  ) => http.patch<ApiSolicitudInventario>(EP.stockSolicitudById(id), { estado, empresaId }),
};

/**
 * Liquidaciones a negocios vía Wise — Bookmy les paga/liquida fondos, no
 * cobra tarjetas de clientes. Scaffold: sin WISE_API_KEY/URL/PROFILE_ID
 * en el backend, el registro queda en PENDIENTE sin llamar a Wise.
 */
export const WiseApi = {
  crear: (data: { empresaId: number; monto: number; moneda?: string }) =>
    http.post<ApiLiquidacionWise>(EP.wiseLiquidaciones, data),
  listar: (empresaId?: number) =>
    http.get<ApiLiquidacionWise[]>(EP.wiseLiquidaciones + qs({ empresaId })),
};

/**
 * Telemetría del panel/web pública de bookmy-next + apertura de la app
 * móvil como proxy de distribución por plataforma (el conteo real de
 * descargas necesita credenciales de App Store/Play que no existen).
 */
export const TelemetriaApi = {
  /** POST /telemetria/pageview — público, lo llama PageviewTracker. */
  pageview: (data: { ruta: string; sesionId: string }) =>
    http.post<void>(EP.telemetriaPageview, data),
  /** POST /telemetria/app-session — lo llamaría la app móvil al abrir. */
  appSession: (data: { plataforma: "ios" | "android" }) =>
    http.post<void>(EP.telemetriaAppSession, data),
  resumen: (dias?: number) =>
    http.get<ApiTelemetriaResumen>(EP.telemetriaResumen + qs({ dias })),
  paginasMasVistas: (dias?: number, limit?: number) =>
    http.get<ApiRankingPagina[]>(EP.telemetriaPaginasMasVistas + qs({ dias, limit })),
  distribucionPlataformas: (dias?: number) =>
    http.get<ApiDistribucionPlataforma[]>(EP.telemetriaDistribucionPlataformas + qs({ dias })),
  /** GET /telemetria/serie — evolución diaria contra el periodo anterior. */
  serie: (dias?: number) => http.get<ApiTelemetriaSerie>(EP.telemetriaSerie + qs({ dias })),
};

/* ── Monitoreo de uso de Bookmy CRM Pro (SUPER_ADMIN) ─────── */
export const UsoProApi = {
  listar: () => http.get<ApiUsoEmpresaPro[]>(EP.usoPro),
  /** Lanza ahora la revisión semanal (envía solo los avisos que tocan). */
  revisar: () => http.post<{ revisadas: number; enviados: number }>(EP.usoProRevisar),
  /** Aviso de buen uso a un negocio; con `mensaje`, uno escrito a mano. */
  avisar: (empresaId: number, mensaje?: string) =>
    http.post<{ enviado: boolean }>(EP.usoProAvisar(empresaId), { mensaje }),
};

/* ── Referidos ────────────────────────────────────────────── */
export const ReferidosApi = {
  /** Público: para el formulario de crear cuenta (?ref=). */
  validar: (codigo: string) =>
    http.get<{ valido: true; empresa: string; mesesBienvenida?: number } | { valido: false }>(EP.referidoValidar(codigo)),
  /** Público: cuenta una visita al enlace de invitación. */
  visita: (codigo: string) => http.post<{ ok: boolean }>(EP.referidoVisita(codigo), {}),
  mio: () => http.get<ApiReferidosMio>(EP.referidosMio),
  invitar: (emails: string[], mensaje?: string) =>
    http.post<{ enviados: number; fallidos: string[] }>(EP.referidosInvitar, { emails, ...(mensaje?.trim() && { mensaje: mensaje.trim() }) }),
  admin: () => http.get<ApiReferidosAdmin>(EP.referidosAdmin),
  otorgarMeses: (empresaId: number, meses: number, motivo: string) =>
    http.post(EP.referidosAdminMeses, { empresaId, meses, motivo }),
  anular: (id: number) => http.post(EP.referidoAnular(id)),
};

/** Programa de referidos de clientes. `empresaId` solo lo usa el superadmin. */
const qEmp = (empresaId?: number, extra = "") => {
  const p = [empresaId ? `empresaId=${empresaId}` : "", extra].filter(Boolean).join("&");
  return p ? `?${p}` : "";
};
export const ReferidosClientesApi = {
  resumen: (empresaId?: number) => http.get<ApiReferidosClientes>(EP.refClientes + qEmp(empresaId)),
  guardarPrograma: (p: ApiProgramaReferidosCliente, empresaId?: number) =>
    http.put<ApiProgramaReferidosCliente>(EP.refClientesPrograma, {
      ...p, mensaje: p.mensaje || undefined, ...(empresaId && { empresaId }),
    }),
  cliente: (userId: number, empresaId?: number) => http.get<ApiReferidoClienteFicha>(EP.refClientesCliente(userId) + qEmp(empresaId)),
  registrar: (codigo: string, invitadoId: number, empresaId?: number) =>
    http.post<{ cupon: ApiCuponCliente }>(EP.refClientesRegistrar, { codigo, invitadoId, ...(empresaId && { empresaId }) }),
  revisar: (empresaId?: number) => http.post<{ revisados: number; completados: number }>(EP.refClientesRevisar + qEmp(empresaId), {}),
  anular: (id: number, empresaId?: number) => http.post(EP.refClientesAnular(id) + qEmp(empresaId), {}),
  validarCodigo: (codigo: string) =>
    http.get<{ valido: false } | { valido: true; empresa: string; quienInvita: string | null; regalo: { tipo: ApiTipoDescuento; valor: number } }>(
      EP.refClientesValidarCodigo(codigo)
    ),
  validarCupon: (codigo: string, total?: number, empresaId?: number) =>
    http.get<ApiValidacionCupon>(EP.refClientesValidarCupon(codigo) + qEmp(empresaId, total != null ? `total=${total}` : "")),
  canjear: (codigo: string, paymentId: number, empresaId?: number) =>
    http.post<{ descuento: number; total: number }>(EP.refClientesCanjear, { codigo, paymentId, ...(empresaId && { empresaId }) }),
};

/* ── Automatizaciones y campañas (SUPER_ADMIN) ────────────── */
/** Filtros de clientes y campañas del negocio. `empresaId` solo lo usa el superadmin. */
const qEmpresa = (empresaId?: number) => (empresaId ? `?empresaId=${empresaId}` : "");
export const MarketingApi = {
  opciones: (empresaId?: number) => http.get<ApiOpcionesMarketing>(EP.marketingOpciones + qEmpresa(empresaId)),
  filtros: (empresaId?: number) => http.get<ApiFiltroCliente[]>(EP.marketingFiltros + qEmpresa(empresaId)),
  vistaPrevia: (criterios: CriteriosFiltro, empresaId?: number) =>
    http.post<ApiVistaPreviaFiltro>(EP.marketingVistaPrevia, { criterios, ...(empresaId && { empresaId }) }),
  crearFiltro: (nombre: string, criterios: CriteriosFiltro, empresaId?: number) =>
    http.post<ApiFiltroCliente>(EP.marketingFiltros, { nombre, criterios, ...(empresaId && { empresaId }) }),
  editarFiltro: (id: number, nombre: string, criterios: CriteriosFiltro, empresaId?: number) =>
    http.patch<ApiFiltroCliente>(EP.marketingFiltro(id), { nombre, criterios, ...(empresaId && { empresaId }) }),
  borrarFiltro: (id: number, empresaId?: number) => http.delete<{ ok: boolean }>(EP.marketingFiltro(id) + qEmpresa(empresaId)),
  campanas: (empresaId?: number) => http.get<ApiCampanaCliente[]>(EP.marketingCampanas + qEmpresa(empresaId)),
  crearCampana: (dto: CampanaClienteDto) => http.post<ApiCampanaCliente>(EP.marketingCampanas, dto),
  enviarCampana: (id: number, empresaId?: number) => http.post<{ ok: boolean }>(EP.marketingCampanaEnviar(id) + qEmpresa(empresaId), {}),
  cancelarCampana: (id: number, empresaId?: number) => http.post<{ ok: boolean }>(EP.marketingCampanaCancelar(id) + qEmpresa(empresaId), {}),
  plantillas: (empresaId?: number) => http.get<ApiPlantillaMensaje[]>(EP.marketingPlantillas + qEmpresa(empresaId)),
  crearPlantilla: (dto: PlantillaMensajeDto) => http.post<ApiPlantillaMensaje>(EP.marketingPlantillas, dto),
  editarPlantilla: (id: number, dto: PlantillaMensajeDto) => http.patch<ApiPlantillaMensaje>(EP.marketingPlantilla(id), dto),
  borrarPlantilla: (id: number, empresaId?: number) => http.delete<{ ok: boolean }>(EP.marketingPlantilla(id) + qEmpresa(empresaId)),
  whatsapp: (empresaId?: number) => http.get<ApiWhatsappEstado>(EP.marketingWhatsapp + qEmpresa(empresaId)),
  conectarWhatsapp: (dto: ConectarWhatsappDto) => http.post<ApiWhatsappEstado>(EP.marketingWhatsapp, dto),
  desconectarWhatsapp: (empresaId?: number) => http.delete<ApiWhatsappEstado>(EP.marketingWhatsapp + qEmpresa(empresaId)),
};

export const MembresiaApi = {
  mia: () => http.get<ApiMembresiaMia>(EP.membresiaMia),
  sedes: (empresaId?: number) => http.get<ApiSedesPlan>(EP.membresiaSedes + (empresaId ? `?empresaId=${empresaId}` : "")),
  /** Crea la sesión de Stripe Checkout; hay que ir a `url`. */
  checkout: (ciclo: ApiCicloPro, sedesExtra: number) =>
    http.post<{ url: string; total: number }>(EP.membresiaCheckout, { ciclo, sedesExtra }),
  confirmar: (sessionId: string) =>
    http.post<{ pagado: boolean; hasta?: string | null }>(EP.membresiaConfirmar, { sessionId }),
  admin: () => http.get<ApiMembresiasAdmin>(EP.membresiaAdmin),
  precios: (p: ApiPreciosMembresia) => http.put<ApiPreciosMembresia>(EP.membresiaPrecios, p),
};

export const AutomatizacionesApi = {
  eventos: () => http.get<{ eventos: ApiEventoAutomatizable[]; variables: string[] }>(EP.automatizacionesEventos),
  listar: () => http.get<ApiAutomatizacion[]>(EP.automatizaciones),
  crear: (dto: AutomatizacionDto) => http.post<ApiAutomatizacion>(EP.automatizaciones, dto),
  actualizar: (id: number, dto: Partial<AutomatizacionDto>) =>
    http.patch<ApiAutomatizacion>(EP.automatizacionById(id), dto),
  eliminar: (id: number) => http.delete(EP.automatizacionById(id)),
  ejecuciones: () => http.get<ApiEjecucionAutomatizacion[]>(EP.automatizacionesEjecuciones),
  campanas: () => http.get<ApiCampanaEmail[]>(EP.campanas),
  crearCampana: (dto: CampanaDto) => http.post<ApiCampanaEmail>(EP.campanas, dto),
  actualizarCampana: (id: number, dto: Partial<CampanaDto>) => http.patch<ApiCampanaEmail>(EP.campanaById(id), dto),
  cancelarCampana: (id: number) => http.post<ApiCampanaEmail>(EP.campanaCancelar(id)),
  destinatarios: (segmento: ApiSegmentoCampana) =>
    http.get<{ segmento: ApiSegmentoCampana; destinatarios: number }>(EP.campanasDestinatarios + qs({ segmento })),
};

/* ── Contabilidad (Bookmy Platino) · Centro documental ─────────
   Los archivos no tienen URL pública: se descargan por el API con el
   token, así que no valen un <a href> ni un <img src> directos. */
export const DocumentosApi = {
  /** GET /contabilidad/documentos — lista paginada y filtrada en el backend. */
  listar: (f: DocumentosFiltro = {}) =>
    http.get<ApiDocumentosPagina>(EP.documentos + qs({ ...f })),

  /** GET /contabilidad/documentos/resumen */
  resumen: (empresaId?: number) =>
    http.get<ApiDocumentosResumen>(EP.documentosResumen + qs({ empresaId })),

  /** POST multipart: campo `archivo` + los datos del documento. */
  subir: (form: FormData) => http.postForm<ApiDocumentoContable>(EP.documentos, form),

  /** PATCH — edita los datos; el archivo no se cambia. */
  actualizar: (id: number, dto: DocumentoDatosDto) =>
    http.patch<ApiDocumentoContable>(EP.documentoById(id), dto),

  /** DELETE — a la papelera (se puede recuperar). */
  aPapelera: (id: number) => http.delete<{ id: number }>(EP.documentoById(id)),

  restaurar: (id: number) => http.post<ApiDocumentoContable>(EP.documentoRestaurar(id)),

  /** DELETE definitivo: solo desde la papelera, no se puede deshacer. */
  eliminarDefinitivo: (id: number) => http.delete<{ id: number }>(EP.documentoDefinitivo(id)),

  /** El archivo, como blob. */
  archivo: (id: number) => http.download(EP.documentoArchivo(id)),
};

/* ── Asistente Bookmy ───────────────────────────────────────────
   El chatbot de la app y su control. Desde el panel, el superadmin lo
   configura y ve su uso (app y panel de los negocios, también por
   negocio) y las conversaciones. Ya no hay modo prueba: estado,
   conversacion, nueva y chat son las de la app (solo CLIENT). */
export const AsistenteApi = {
  estado: () => http.get<ApiEstadoAsistente>(EP.asistenteEstado),
  conversacion: () => http.get<ApiConversacionActualAsistente>(EP.asistenteConversacion),
  nueva: () => http.post<{ ok: boolean }>(EP.asistenteConversacionNueva, {}),
  chat: (texto: string, conversacionId?: string | null, accion?: ApiAccionAsistente) =>
    http.post<ApiRespuestaAsistente>(EP.asistenteChat, {
      texto,
      ...(conversacionId ? { conversacionId } : {}),
      ...(accion ? { accion } : {}),
    }),
  config: () => http.get<ApiConfigAsistente>(EP.asistenteAdminConfig),
  guardarConfig: (dto: ConfigAsistenteDto) => http.put<ApiConfigAsistente>(EP.asistenteAdminConfig, dto),
  resumen: (dias = 7) => http.get<ApiResumenAsistente>(EP.asistenteAdminResumen + qs({ dias })),
  /** empresaId: solo las de ese negocio (canal NEGOCIO). */
  conversaciones: (p: { pagina?: number; limite?: number; canal?: ApiCanalAsistente | ""; q?: string; empresaId?: number }) =>
    http.get<ApiConversacionesAsistente>(EP.asistenteAdminConversaciones + qs(p)),
  conversacionDetalle: (id: string) => http.get<ApiConversacionAsistenteDetalle>(EP.asistenteAdminConversacion(id)),
  /** Uso por negocio en los últimos `dias`: todas las empresas, con o
      sin uso. `q` busca por nombre. */
  negocios: (p: { dias?: number; q?: string; pagina?: number; limite?: number } = {}) =>
    http.get<ApiNegociosAdmin>(EP.asistenteAdminNegocios + qs(p)),
  /** Enciende o apaga el asistente de un negocio. Devuelve su fila. */
  guardarNegocio: (empresaId: number, dto: NegocioAsistenteDto) =>
    http.put<ApiFilaNegocioAdmin>(EP.asistenteAdminNegocio(empresaId), dto),
};

/* ── Asistente Bookmy del negocio ───────────────────────────────
   El chat del panel para el dueño y el administrador de sede, con
   Pro o Platino: reserva, cancela y mueve citas y da de alta clientes
   de verdad, siempre tras una confirmación. El negocio y la sede los
   pone el backend con la sesión. Mismas cuatro llamadas que las de la
   app (estado, conversacion, nueva, chat), para que un mismo chat
   pueda usar una u otra. */
export const AsistenteNegocioApi = {
  /** Siempre 200 para estos roles: `motivo` dice por qué no está disponible. */
  estado: () => http.get<ApiEstadoNegocio>(EP.asistenteNegocioEstado),
  conversacion: () => http.get<ApiConversacionNegocio>(EP.asistenteNegocioConversacion),
  /** Devuelve la conversación nueva, vacía. */
  nueva: () => http.post<ApiConversacionNegocio>(EP.asistenteNegocioConversacionNueva, {}),
  chat: (texto: string, conversacionId?: string | null, accion?: ApiAccionNegocio) =>
    http.post<ApiRespuestaChatNegocio>(EP.asistenteNegocioChat, {
      texto,
      ...(conversacionId ? { conversacionId } : {}),
      ...(accion ? { accion } : {}),
    }),
};

/* ── Qore: tiendas online (Amazon, eBay) ───────────────────
   Conectar cuentas y sincronizar es del dueño (y del superadmin, que
   indica la empresa). Las credenciales se mandan una vez y no vuelven. */
export const MarketplacesApi = {
  listar: (empresaId?: number) =>
    http.get<import("./types").ApiMarketplaces>(EP.stockMarketplaces + qs({ empresaId })),
  mercados: () =>
    http.get<Record<import("./types").ApiPlataformaMarketplace, { id: string; nombre: string }[]>>(
      EP.stockMarketplacesMercados,
    ),
  crear: (dto: import("./types").CrearCuentaMarketplaceDto) =>
    http.post<import("./types").ApiCuentaMarketplace>(EP.stockMarketplaces, dto),
  actualizar: (id: number, dto: Partial<import("./types").CrearCuentaMarketplaceDto> & { activa?: boolean }) =>
    http.patch<import("./types").ApiCuentaMarketplace>(EP.stockMarketplaceById(id), dto),
  borrar: (id: number, empresaId?: number) =>
    http.delete<{ ok: boolean }>(EP.stockMarketplaceById(id) + qs({ empresaId })),
  sincronizar: (empresaId?: number, cuentaId?: number) =>
    http.post<import("./types").ApiSyncMarketplaces>(
      EP.stockMarketplacesSincronizar + qs({ empresaId, cuentaId }),
      {},
    ),
};
