import type { NavItem } from "@/models";

/* ── Constantes de rutas ─────────────────────────────────── */
export const ROUTES = {
  login: "/login",
  /** El mismo acceso con la identidad de QoreTech (equipo de QORE Technology) */
  loginQore: "/login-qore",
  dashboard: "/dashboard",
  employeeDashboard: "/employee-dashboard",
  employeeCalendario: "/employee-dashboard/calendario",
  empresas: "/empresas",
  administradores: "/administradores",
  reservas: "/reservas",
  reservaNueva: "/reservas/nueva",
  clientes: "/clientes",
  /** Tablero de prospectos (los que aún no son clientes) */
  prospectos: "/clientes/prospectos",
  /** Segmentos de clientes (filtros guardados para campañas, Pro) */
  segmentos: "/clientes/segmentos",
  facturacion: "/facturacion",
  facturas: "/facturacion",
  /** Solo las facturas (las que van a la DIAN) */
  facturasDian: "/facturacion/facturas",
  gastos: "/facturacion/gastos",
  /** Grupos de facturas enviados a la DIAN */
  facturasElectronicas: "/facturacion/electronicas",
  estadisticas: "/estadisticas",
  servicios: "/servicios",
  calendario: "/calendario",
  personal: "/personal",
  /** Nómina del equipo (Bookmy CRM Pro) */
  nomina: "/personal/nomina",
  resenas: "/resenas",
  sedes: "/sedes",
  stock: "/stock",
  comunicacion: "/comunicacion",
  configuracion: "/configuracion",
  /** Plan del negocio: qué incluye, la prueba (si está activa) y contratación */
  plan: "/plan",
  /** Verificación de identidad del negocio (KYC) */
  verificacion: "/verificacion",
  /** Auditoría de login (IP, país, dispositivo) — solo SUPER_ADMIN */
  accesos: "/accesos",
  /** Monitoreo manual de Bookmy CRM Pro (vencimientos + avisos) — solo SUPER_ADMIN */
  planMonitoreo: "/plan-monitoreo",
  /** Telemetría del panel/web + distribución de la app — solo SUPER_ADMIN */
  telemetria: "/telemetria",
  /** Liquidaciones a negocios vía Wise (scaffold) — solo SUPER_ADMIN */
  liquidaciones: "/liquidaciones",
  /** Referidos: panel del superadmin y vista del dueño (código y puntos) */
  referidos: "/referidos",
  /** Automatizaciones y campañas de correo — solo SUPER_ADMIN */
  automatizaciones: "/automatizaciones",
  /** Pagar o renovar Bookmy CRM Pro */
  planPagar: "/plan/pagar",
  /** Control de membresías (superadmin) */
  membresias: "/membresias",
  /** Asistente Bookmy. Dueño y admin de sede (Pro): el chat del negocio.
      Superadmin: su control (uso, configuración y conversaciones). */
  asistente: "/asistente-bookmy",
  /** Ayuda / Documentación — el botón del menú lateral, para todos los roles */
  ayuda: "/ayuda",
  /** Contabilidad (Bookmy Platino): portada con las secciones del módulo */
  contabilidad: "/contabilidad",
  /** Contabilidad · Centro documental: contratos, facturas, comprobantes */
  contabilidadDocumentos: "/contabilidad/documentos",
} as const;

/** Vista de edición de una sede (Datos + Imágenes) — reemplaza el
    modal anterior; se navega en vez de abrirse encima de la pantalla. */
export const sedeEditarPath = (id: number | string) => `/sedes/${id}/editar`;

/* ── Navegación por rol y plan ───────────────────────────── */
/**
 * Menú de un negocio con el plan gratuito: reservas, clientes, servicios,
 * personal, calendario, reseñas y sedes. Reseñas y Sedes faltaban y solo
 * se llegaba a ellas escribiendo la dirección a mano.
 */
const ADMIN_ITEMS_FREE: NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: ROUTES.dashboard, icon: "layout" },
  { id: "reservas", label: "Reservas", href: ROUTES.reservas, icon: "calendar" },
  {
    id: "clientes", label: "Clientes", href: ROUTES.clientes, icon: "users",
    children: [
      { id: "clientesLista", label: "Clientes", href: ROUTES.clientes, icon: "users" },
      { id: "prospectos", label: "Prospectos", href: ROUTES.prospectos, icon: "tag" },
    ],
  },
  { id: "servicios", label: "Servicios", href: ROUTES.servicios, icon: "scissors" },
  { id: "personal", label: "Personal", href: ROUTES.personal, icon: "user" },
  { id: "calendario", label: "Calendario", href: ROUTES.calendario, icon: "calendar" },
  { id: "resenas", label: "Reseñas", href: ROUTES.resenas, icon: "star" },
  { id: "sedes", label: "Sedes", href: ROUTES.sedes, icon: "mapPin" },
  { id: "plan", label: "Plan", href: ROUTES.plan, icon: "star" },
  { id: "referidos", label: "Invita y gana", href: ROUTES.referidos, icon: "tag" },
  { id: "verificacion", label: "Verificación", href: ROUTES.verificacion, icon: "shield" },
  { id: "configuracion", label: "Configuración", href: ROUTES.configuracion, icon: "settings" },
  { id: "logout", label: "Cerrar sesión", href: ROUTES.login, icon: "logOut" },
];

/** Clientes con Segmentos (los filtros de las campañas, que son de Pro). */
const SEGMENTOS_ITEM: NavItem = { id: "segmentos", label: "Segmentos", href: ROUTES.segmentos, icon: "tag" };
const conSegmentos = (it: NavItem): NavItem =>
  it.id === "clientes" ? { ...it, children: [...(it.children ?? []), SEGMENTOS_ITEM] } : it;

/** Personal con su submenú: la lista del equipo y la nómina (Pro). */
const PERSONAL_CON_NOMINA: NavItem = {
  id: "personal",
  label: "Personal",
  href: ROUTES.personal,
  icon: "user",
  children: [
    { id: "personalLista", label: "Personal", href: ROUTES.personal, icon: "user" },
    { id: "nomina", label: "Nómina", href: ROUTES.nomina, icon: "wallet" },
  ],
};

/** Lo que añade Bookmy CRM Pro (contratado o durante la prueba). */
const ADMIN_ITEMS_PRO: NavItem[] = [
  ...ADMIN_ITEMS_FREE.slice(0, 7).map((it) => conSegmentos(it.id === "personal" ? PERSONAL_CON_NOMINA : it)),
  /* El chat que reserva, cancela y mueve citas por el dueño o el admin
     de sede. En el raíl va en «Día a día», junto a Reservas (reparto.ts). */
  { id: "asistente", label: "Asistente Bookmy", href: ROUTES.asistente, icon: "chat" },
  {
    id: "facturacion",
    label: "Facturación",
    href: ROUTES.facturacion,
    icon: "dollar",
    children: [
      { id: "facturas", label: "Tickets", href: ROUTES.facturas, icon: "invoice" },
      { id: "facturasDian", label: "Facturas", href: ROUTES.facturasDian, icon: "fileText" },
      { id: "gastos", label: "Gastos", href: ROUTES.gastos, icon: "receipt" },
      { id: "facturasElectronicas", label: "Facturas Electrónicas", href: ROUTES.facturasElectronicas, icon: "fileCheck" },
    ],
  },
  { id: "estadisticas", label: "Estadísticas", href: ROUTES.estadisticas, icon: "barChart" },
  { id: "sedes", label: "Sedes", href: ROUTES.sedes, icon: "mapPin" },
  { id: "stock", label: "Stock e insumos", href: ROUTES.stock, icon: "box" },
  { id: "comunicacion", label: "Comunicación", href: ROUTES.comunicacion, icon: "message" },
  { id: "automatizaciones", label: "Campañas", href: ROUTES.automatizaciones, icon: "bot" },
  { id: "plan", label: "Plan", href: ROUTES.plan, icon: "star" },
  { id: "referidos", label: "Invita y gana", href: ROUTES.referidos, icon: "tag" },
  { id: "verificacion", label: "Verificación", href: ROUTES.verificacion, icon: "shield" },
  { id: "configuracion", label: "Configuración", href: ROUTES.configuracion, icon: "settings" },
  { id: "logout", label: "Cerrar sesión", href: ROUTES.login, icon: "logOut" },
];

/**
 * Módulos que solo entran en Bookmy CRM Pro. Quien no lo tenga no los ve
 * en el menú y, si escribe la ruta, el panel le enseña qué se está
 * perdiendo en vez de un error.
 *
 * Basta con la ruta padre: también cubre lo que cuelga de ella
 * (`/facturacion/gastos`).
 */
export const RUTAS_DE_PAGO: readonly string[] = [
  ROUTES.stock,
  ROUTES.comunicacion,
  ROUTES.facturacion,
  ROUTES.estadisticas,
  ROUTES.automatizaciones,
  ROUTES.nomina,
  ROUTES.segmentos,
  ROUTES.asistente,
];

/** Nombre del módulo de pago al que pertenece una ruta, si es de pago. */
export function moduloDePago(pathname: string): string | null {
  const ruta = RUTAS_DE_PAGO.find(
    (r) => pathname === r || pathname.startsWith(`${r}/`)
  );
  if (!ruta) return null;
  return (
    {
      [ROUTES.stock]: "stock",
      [ROUTES.comunicacion]: "comunicacion",
      [ROUTES.facturacion]: "facturacion",
      [ROUTES.estadisticas]: "estadisticas",
      [ROUTES.automatizaciones]: "campanas",
      [ROUTES.nomina]: "nomina",
      [ROUTES.segmentos]: "campanas",
      [ROUTES.asistente]: "asistente",
    }[ruta] ?? null
  );
}

/**
 * Contabilidad: el módulo de Bookmy Platino. Va creciendo por secciones;
 * cada una que se abre es un hijo más (y una pestaña más arriba).
 * El padre y el primer hijo comparten ruta a propósito, igual que en
 * Facturación: `/contabilidad` es el resumen.
 */
const CONTABILIDAD_ITEM: NavItem = {
  id: "contabilidad",
  label: "Contabilidad",
  href: ROUTES.contabilidad,
  icon: "chart",
  children: [
    { id: "contabilidadResumen", label: "Resumen", href: ROUTES.contabilidad, icon: "grid" },
    { id: "contabilidadDocumentos", label: "Centro documental", href: ROUTES.contabilidadDocumentos, icon: "fileText" },
  ],
};

/**
 * Módulos que solo entran en Bookmy Platino. Mismo trato que
 * RUTAS_DE_PAGO: quien no lo tenga no los ve en el menú y, si escribe la
 * ruta, se le enseña qué es en vez de un error.
 */
export const RUTAS_PLATINO: readonly string[] = [ROUTES.contabilidad];

/** true si la ruta pertenece a un módulo de Bookmy Platino. */
export function esRutaPlatino(pathname: string): boolean {
  return RUTAS_PLATINO.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

const EMPLOYEE_ITEMS: NavItem[] = [
  { id: "emp-main", label: "Mis Reservas", href: ROUTES.employeeDashboard, icon: "calendar" },
  { id: "calendario", label: "Calendario", href: ROUTES.employeeCalendario, icon: "calendar" },
  /* La pantalla de Configuración es enteramente personal (perfil propio,
     cambiar su contraseña, tema, idioma) — no depende de permisos de
     admin, así que el profesional también debe poder entrar ahí.
     El plan y la verificación del negocio NO son suyos: no los ve. */
  { id: "configuracion", label: "Configuración", href: ROUTES.configuracion, icon: "settings" },
  { id: "logout", label: "Cerrar sesión", href: ROUTES.login, icon: "logOut" },
];

/** @deprecated Usa `navParaSesion`: el menú depende del plan, no solo del rol. */
export const NAV_BY_ROLE: Record<string, NavItem[]> = {
  superadmin: [
    { id: "dashboard", label: "Dashboard", href: ROUTES.dashboard, icon: "layout" },
    { id: "empresas", label: "Empresas", href: ROUTES.empresas, icon: "building" },
    { id: "administradores", label: "Administradores", href: ROUTES.administradores, icon: "shield" },
    /* Cola de verificaciones de identidad de los negocios */
    { id: "verificacion", label: "Verificaciones", href: ROUTES.verificacion, icon: "shield" },
    { id: "reservas", label: "Reservas", href: ROUTES.reservas, icon: "calendar" },
    {
      id: "clientes", label: "Clientes", href: ROUTES.clientes, icon: "users",
      children: [
        { id: "clientesLista", label: "Clientes", href: ROUTES.clientes, icon: "users" },
        { id: "prospectos", label: "Prospectos", href: ROUTES.prospectos, icon: "tag" },
        { id: "segmentos", label: "Segmentos", href: ROUTES.segmentos, icon: "tag" },
      ],
    },
    {
      id: "facturacion",
      label: "Facturación",
      href: ROUTES.facturacion,
      icon: "dollar",
      /* Submenú: Facturación se despliega en Facturas y Gastos */
      children: [
        { id: "facturas", label: "Tickets", href: ROUTES.facturas, icon: "invoice" },
        { id: "facturasDian", label: "Facturas", href: ROUTES.facturasDian, icon: "fileText" },
        { id: "gastos", label: "Gastos", href: ROUTES.gastos, icon: "receipt" },
        { id: "facturasElectronicas", label: "Facturas Electrónicas", href: ROUTES.facturasElectronicas, icon: "fileCheck" },
      ],
    },
    { id: "estadisticas", label: "Estadísticas", href: ROUTES.estadisticas, icon: "barChart" },
    /* Bookmy Platino. El superadmin entra eligiendo la empresa. */
    CONTABILIDAD_ITEM,
    { id: "servicios", label: "Servicios", href: ROUTES.servicios, icon: "scissors" },
    { id: "calendario", label: "Calendario", href: ROUTES.calendario, icon: "calendar" },
    PERSONAL_CON_NOMINA,
    { id: "resenas", label: "Reseñas", href: ROUTES.resenas, icon: "star" },
    { id: "sedes", label: "Sedes", href: ROUTES.sedes, icon: "mapPin" },
    { id: "stock", label: "Stock e insumos", href: ROUTES.stock, icon: "box" },
    { id: "comunicacion", label: "Comunicación", href: ROUTES.comunicacion, icon: "message" },
    { id: "accesos", label: "Seguimiento y Control", href: ROUTES.accesos, icon: "shield" },
    { id: "planMonitoreo", label: "Monitoreo Pro", href: ROUTES.planMonitoreo, icon: "clock" },
    { id: "telemetria", label: "Telemetría", href: ROUTES.telemetria, icon: "barChart" },
    { id: "liquidaciones", label: "Liquidaciones Wise", href: ROUTES.liquidaciones, icon: "wallet" },
    { id: "membresias", label: "Membresías", href: ROUTES.membresias, icon: "crown" },
    { id: "referidos", label: "Referidos", href: ROUTES.referidos, icon: "tag" },
    { id: "automatizaciones", label: "Automatizaciones", href: ROUTES.automatizaciones, icon: "bot" },
    { id: "asistente", label: "Asistente Bookmy", href: ROUTES.asistente, icon: "chat" },
    { id: "configuracion", label: "Configuración", href: ROUTES.configuracion, icon: "settings" },
    { id: "logout", label: "Cerrar sesión", href: ROUTES.login, icon: "logOut" },
  ],
  owner: ADMIN_ITEMS_FREE,
  admin: ADMIN_ITEMS_FREE,
  employee: EMPLOYEE_ITEMS,
};

/**
 * Menú de la sesión: el superadmin lo ve todo; un negocio ve el plan
 * gratuito y, si tiene Pro (contratado o de prueba), los cuatro módulos
 * de pago. Con Bookmy Platino, el dueño ve además Contabilidad.
 */
export function navParaSesion(role: string, pro: boolean, platino = false): NavItem[] {
  if (role === "superadmin" || role === "employee") return NAV_BY_ROLE[role] ?? [];
  const items = pro ? ADMIN_ITEMS_PRO : ADMIN_ITEMS_FREE;
  /* Los referidos son del negocio entero: solo los gestiona su dueño. */
  if (role !== "owner") return items.filter((i) => i.id !== "referidos");
  /* El dueño gestiona también a los administradores de sus sedes. */
  const i = items.findIndex((it) => it.id === "personal");
  const delDueno = [...items.slice(0, i + 1), ADMINS_SEDES_ITEM, ...items.slice(i + 1)];
  /* La contabilidad es del negocio entero, no de una sede: solo el dueño,
     y solo con Platino. Va detrás de Estadísticas, con el resto del dinero. */
  if (!platino) return delDueno;
  const j = delDueno.findIndex((it) => it.id === "estadisticas");
  const tras = j >= 0 ? j : delDueno.findIndex((it) => it.id === "plan") - 1;
  return [...delDueno.slice(0, tras + 1), CONTABILIDAD_ITEM, ...delDueno.slice(tras + 1)];
}

const ADMINS_SEDES_ITEM: NavItem = {
  id: "administradores", label: "Administradores", href: ROUTES.administradores, icon: "shield",
};

/* ── Constantes de almacenamiento ─────────────────────────── */
export const THEME_STORAGE_KEY = "bookmy-theme";
export const SESSION_STORAGE_KEY = "bookmy-session";

/* ── Constantes de formato ────────────────────────────────── */
export const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/* ── Agenda por defecto del asistente de reservas ────────── */
/**
 * @deprecated Horario inventado: no corresponde a ninguna sede real y
 * hacía que el asistente ofreciera franjas que el backend rechazaba
 * con 400 (fuera de horario o en domingo).
 *
 * El horario real se resuelve en `@/lib/disponibilidad` → resolverHorario,
 * que replica la precedencia del backend: tabla `horario_sede` y, si no
 * hay filas, el JSON `sede.horario`.
 *
 * Solo sigue aquí porque lo usa BookingWizardController, que está sin uso.
 */
export const HORARIO_DEFECTO = { apertura: "08:00", cierre: "20:00" } as const;
/** Días hacia adelante que el calendario permite agendar */
export const DIAS_AGENDABLES = 60;

/* ── Estados de reservas ─────────────────────────────────── */
export const ESTADOS_RESERVA = ["todos", "pendiente", "confirmada", "atendida", "cancelado", "noShow"] as const;

/* ── Imágenes servidas por el backend ────────────────────── */
/**
 * Base de las imágenes (fotos de perfil, logos, fotos de sede).
 *
 * FUENTE ÚNICA: esta misma línea estaba copiada tal cual en
 * SedeSelector, ReciboConfirmacion y ReservaPopupContext, y de cada
 * copia había que acordarse por separado. Ahora los tres importan de
 * aquí.
 *
 * El valor por defecto sigue siendo bookmy.es a propósito: es lo que
 * hace hoy producción y cambiarlo rompería todas las fotos mientras no
 * exista el host nuevo. El día del cambio de dominio basta con poner
 * NEXT_PUBLIC_API_BASE_URL_IMG al host de los ficheros y volver a
 * desplegar (NEXT_PUBLIC_* se incrusta al compilar, no se lee al
 * arrancar). Lo que esta variable NO arregla son las URLs absolutas ya
 * guardadas en la base de datos: de eso se encarga el rewrite de
 * /uploads de next.config.mjs.
 */
export const IMG_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL_IMG || "https://bookmy.es/";

/**
 * URL absoluta de una imagen del backend. Las rutas que ya vienen
 * absolutas (http/https o data:) se devuelven tal cual: es lo que guardan
 * los insumos cuando las fotos van al espacio web (la URL pública entera).
 * @param ruta Ruta relativa guardada en la BD (p. ej. "uploads/ab.jpg") o URL.
 */
export function fotoUrl(ruta: string | null | undefined): string | null {
  if (!ruta) return null;
  return /^(https?:|data:)/i.test(ruta) ? ruta : `${IMG_BASE_URL}${ruta}`;
}

/* ── Web de QORE Technology ──────────────────────────────── */
/**
 * Web pública de QORE Technology: a ella llevan el logo y el enlace
 * «Volver a qoretechnology.com» del acceso de QoreTech (/login-qore).
 * En local, la web de QORE corre en http://localhost:3000. Como toda
 * NEXT_PUBLIC_*, se incrusta al compilar: cambiarla pide volver a desplegar.
 */
export const QORE_URL = process.env.NEXT_PUBLIC_QORE_URL || "https://qoretechnology.com";

/* ── Helpers de formato compartidos ──────────────────────── */
export function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function fmtFechaCorta(fecha: string): string {
  // 2026-10-02 → 02.10.2026
  return fecha.split("-").reverse().join(".");
}

export function fmtFechaLarga(fecha: string): string {
  if (!fecha) return "—";
  const [y, m, d] = fecha.split("-");
  return `${d} ${MESES_CORTOS[+m - 1]} ${y}`;
}

/**
 * Importe en la moneda y el formato de un país (EUR → 25,00 € · COP → $ 45.000).
 *
 * `locale` y `decimales` van sin valor por defecto a propósito: cuando traían
 * los de España, cualquier llamada nueva que se olvidara de pasarlos imprimía
 * los pesos con los separadores y los dos decimales españoles sin que nada
 * avisara. Ahora no compila. Salen de `useRegion().pais` (locale y
 * decimalesMoneda); los componentes tienen ahí también `fmtMoneda(valor)` ya
 * atado al país y es lo que deben usar — esta función es para el resto, como
 * el PDF de la factura, que no es un componente.
 */
export function fmtMoneda(
  valor: number,
  moneda: string,
  locale: string,
  decimales: number,
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: moneda,
      minimumFractionDigits: decimales,
      maximumFractionDigits: decimales,
    }).format(valor);
  } catch {
    return `${valor.toFixed(decimales)} ${moneda}`;
  }
}

/* ── Horario semanal de sedes ────────────────────────────── */
const DIAS_SEMANA: ReadonlyArray<{ key: string; label: string }> = [
  { key: "lunes", label: "Lun" },
  { key: "martes", label: "Mar" },
  { key: "miércoles", label: "Mié" },
  { key: "jueves", label: "Jue" },
  { key: "viernes", label: "Vie" },
  { key: "sábado", label: "Sáb" },
  { key: "domingo", label: "Dom" },
];

/**
 * Resume el horario semanal agrupando días consecutivos iguales.
 * { lunes:"10:00-19:00", …, domingo:"Cerrado" } →
 * ["Lun–Sáb: 10:00-19:00", "Dom: Cerrado"]
 */
export function resumenHorario(horario: Record<string, string> | null | undefined): string[] {
  if (!horario) return [];
  const dias = DIAS_SEMANA
    .map((d) => ({ ...d, valor: (horario[d.key] || "").trim() }))
    .filter((d) => d.valor);
  const grupos: Array<{ desde: string; hasta: string; valor: string }> = [];
  for (const d of dias) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.valor === d.valor) ultimo.hasta = d.label;
    else grupos.push({ desde: d.label, hasta: d.label, valor: d.valor });
  }
  return grupos.map((g) =>
    `${g.desde === g.hasta ? g.desde : `${g.desde}–${g.hasta}`}: ${g.valor}`
  );
}
