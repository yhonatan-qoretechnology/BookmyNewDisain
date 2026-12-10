/* ============================================================
   Facturación — Controllers (Emisor + Facturas + Gastos)
   ------------------------------------------------------------
   · FacturasController  → una factura por cada pago real del API
                           (PaymentModule, GET /payments/filter) con
                           alcance por rol resuelto en el front, ya
                           que el endpoint no valida token/rol.
   · FiltroFacturasController → opciones de empresa/sede para los
                           selectores de Facturación, según el rol.
   · EmisorController    → datos de la empresa (logo, NIT, contacto)
                           y de la sede, para la cabecera de la factura.
   · CategoriasGastoController → GET/POST/DELETE /categorias-gasto
                           (base del sistema + propias de la empresa).
   · GastosController    → GET /gastos/filter, POST/PATCH/DELETE /gastos,
                           POST /gastos/upload (comprobante).
============================================================ */
import type { Session } from "@/models";
import { fotoUrl } from "@/constants";
import {
  AppointmentsApi, CategoriasGastoApi, EmpresasApi, GastosApi,
  PaymentsApi, ProfesionalesApi, SedesApi, ServicesApi,
} from "@/api/modules";
import type { ApiEnvioDian, ApiGasto, ApiPaymentFiltered, ApiPaymentMethod, ApiPrice, ApiProfesional, ApiService } from "@/api/types";
import { ApiError, http } from "@/api/http";
import { EP } from "@/api/endpoints";
import { BookingController } from "./BookingController";

/* ============================================================
   Tipos
============================================================ */
export type EstadoFactura = "pagado" | "pendiente" | "cancelado";

/** Datos de la empresa que encabezan la factura */
export interface Emisor {
  nombre: string;
  nit: string | null;
  telefono: string | null;
  email: string | null;
  web: string | null;
  logo: string | null;
  /** Sede que presta el servicio */
  sedeNombre: string | null;
  sedeDireccion: string | null;
  sedeTelefono: string | null;
}

export interface FacturaItem {
  concepto: string;
  cantidad: number;
  precio: number;
  /** ISO 4217 ("EUR"/"USD") solo si esta línea se cobró en una moneda
      distinta a la de la factura (`Factura.moneda`); si no, null. */
  moneda?: string | null;
  /** id del payment_item cuando la línea es un adicional; la del servicio no lo lleva y no se puede quitar. */
  itemId?: number;
}

export interface Factura {
  id: string;            // T-123 (ticket) o F-000001 (factura)
  /** Ticket (no va a la DIAN) o factura (consecutivo propio del negocio) */
  tipo: "ticket" | "factura";
  /** id numérico real del pago, para añadir o quitar adicionales */
  apiId?: number;
  reservaId: string;     // reserva que la originó
  cliente: string;
  clienteEmail?: string;
  clienteTelefono?: string;
  /** Foto de perfil del cliente (heredada de la reserva de origen) */
  clienteFoto?: string | null;
  servicio: string;
  fecha: string;         // ISO yyyy-mm-dd
  hora?: string;
  total: number;
  /** Moneda del país de la empresa: el pago del backend no la devuelve. */
  moneda: string;
  estado: EstadoFactura;
  sedeId?: string;
  sedeNombre?: string;
  profesional?: string;
  metodoPago?: string;
  items: FacturaItem[];
  /** Grupo con el que se envió a la DIAN; null/undefined = sin enviar */
  envioDianId?: number | null;
}

/** Categoría de gasto — base del sistema (esBase) o propia de la empresa */
export interface CategoriaGasto {
  id: string;
  nombre: string;
  esBase: boolean;
}

export interface Gasto {
  id: string;
  gasto: string;             // descripcion en el API
  categoriaId: string;
  categoria: string;         // nombre de la categoría, resuelto para mostrar en la tabla
  fecha: string;             // ISO yyyy-mm-dd
  ticket: string | null;     // ticketUrl del comprobante subido
  ticketNombre?: string;     // derivado de la URL
  total: number;
  sedeId: string;
  proveedor: string;
  estado: "PAGADO" | "PENDIENTE";
}

/** Alcance compartido por Facturas y Gastos: qué sede(s) consultar según el rol */
interface AlcanceFiltro {
  empresaId?: string;
  sedeId?: string;
}

export interface FiltrosFactura extends AlcanceFiltro {
  /** Búsqueda libre: coincide con ID, cliente o servicio */
  q?: string;
  fecha?: string;
}

export interface FiltrosGasto extends AlcanceFiltro {
  gasto?: string;
  categoriaId?: string;
  fecha?: string;
}

/* ============================================================
   Helpers
============================================================ */
const norm = (s: string) =>
  (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const match = (value: string, filter?: string) =>
  !filter || norm(value).includes(norm(filter));

/** Estado de la factura a partir del PaymentStatus del backend */
function estadoDesdePago(status?: string): EstadoFactura {
  if (status === "PAID") return "pagado";
  if (status === "FAILED" || status === "CANCELLED") return "cancelado";
  return "pendiente";
}

/** Nombre del servicio de un pago, con traducciones (mismo criterio que ReservasController) */
function nombreServicioPago(p: ApiPaymentFiltered, language: string): string {
  const ref = p.service || p.appointment?.service;
  if (!ref) return "—";
  const trad = ref.translations?.find((t) => t.language === language) || ref.translations?.[0];
  return trad?.name || ref.name || "—";
}

/** Método de pago legible: tarjeta saneada (marca + últimos 4) o efectivo */
function metodoPagoDesdePago(p: ApiPaymentFiltered): string | undefined {
  if (p.method === "CASH") return "Efectivo";
  if (p.method === "WISE") return "Transferencia (Wise)";
  if (p.method === "CARD") {
    const partes = [p.card?.brand?.toUpperCase(), p.card?.last4 ? `•••• ${p.card.last4}` : null].filter(Boolean);
    return partes.length ? partes.join(" ") : "Tarjeta";
  }
  return undefined;
}

/** Pago (PaymentModule, GET /payments/filter) → Factura de la tabla */
function facturaDesdePago(p: ApiPaymentFiltered, language: string, moneda: string): Factura {
  const ref = p.service || p.appointment?.service;
  /* «Otro servicio»: lo que se cobró es el concepto escrito a mano */
  const servicio = ref?.interno && p.appointment?.notas ? p.appointment.notas : nombreServicioPago(p, language);
  const total = Number(p.totalAmount || 0);
  const esFactura = p.tipoDocumento === "FACTURA" && p.numeroFactura != null;
  return {
    id: esFactura ? `F-${String(p.numeroFactura).padStart(6, "0")}` : `T-${p.id}`,
    tipo: esFactura ? "factura" : "ticket",
    reservaId: p.appointmentId != null ? String(p.appointmentId) : String(p.id),
    cliente: p.user?.UserData?.name || p.user?.email || `#${p.userId}`,
    clienteEmail: p.user?.email,
    clienteTelefono: p.user?.UserData?.phone,
    clienteFoto: p.user?.fotoPerfil || null,
    servicio,
    fecha: (p.createdAt || "").slice(0, 10) || "—",
    hora: p.createdAt ? p.createdAt.slice(11, 16) : undefined,
    total,
    apiId: p.id,
    moneda,
    estado: estadoDesdePago(p.status),
    sedeId: p.appointment?.sedeId != null ? String(p.appointment.sedeId) : undefined,
    metodoPago: metodoPagoDesdePago(p),
    envioDianId: p.envioDianId ?? null,
    /* Si el backend devuelve adicionales (payment_items) se pintan como
       lineas propias; si no, se cae a la unica linea del servicio, que es lo
       que habia antes. El servicio va SIEMPRE primero: el total de la factura
       es su tarifa mas los adicionales. */
    items: (p.items && p.items.length > 0)
      ? [
          { concepto: servicio, cantidad: 1, precio: Number((total - p.items.reduce((s2, it) => s2 + it.cantidad * it.precioUnitario, 0)).toFixed(2)) },
          ...p.items.map((it) => ({ concepto: it.concepto, cantidad: it.cantidad, precio: it.precioUnitario, moneda: it.moneda ?? null, itemId: it.id })),
        ]
      : [{ concepto: servicio, cantidad: 1, precio: total }],
  };
}

/**
 * Resuelve qué sedes consultar (en /payments/filter o /gastos/filter) según el rol:
 *  · admin (sede)   → siempre su propia sede, sin opción de cambiarla.
 *  · owner (empresa) → la sede elegida, o todas las de su empresa.
 *  · superadmin      → la sede elegida; si no, las de la empresa elegida;
 *                      si tampoco, sin restricción (undefined = todo el sistema).
 */
async function resolverSedesConsulta(session: Session | null, f: AlcanceFiltro): Promise<number[] | undefined> {
  if (!session) return [];

  if (session.role === "admin") {
    return session.sedeId ? [Number(session.sedeId)] : [];
  }

  if (session.role === "owner") {
    if (f.sedeId) return [Number(f.sedeId)];
    const sedes = await SedesApi.findByEmpresa(Number(session.negocioId)).catch(() => []);
    return (sedes || []).map((s) => s.id);
  }

  /* superadmin */
  if (f.sedeId) return [Number(f.sedeId)];
  if (f.empresaId) {
    const sedes = await SedesApi.findByEmpresa(Number(f.empresaId)).catch(() => []);
    return (sedes || []).map((s) => s.id);
  }
  return undefined;
}

/* ============================================================
   EmisorController — cabecera de la factura
   GET /empresas/:id  ·  GET /sedes/:id
============================================================ */
/* Caché corta: si se cambia el logo en Configuración, se ve en minutos
   aunque no se llame a invalidate(). */
const emisorCache = new Map<string, { emisor: Emisor; ts: number }>();
const EMISOR_TTL_MS = 5 * 60 * 1000;

export const EmisorController = {
  /**
   * Datos de la empresa (y sede) que emite la factura.
   * @param session Sesión activa (aporta empresa y sede).
   * @param sedeId  Sede concreta de la factura; si no llega, la de la sesión.
   */
  async get(session: Session | null, sedeId?: string | null): Promise<Emisor> {
    const sede = sedeId || session?.sedeId || "";
    const keySede = `sede:${sede}|${session?.negocioId || ""}`;
    const hit = emisorCache.get(keySede);
    if (hit && Date.now() - hit.ts < EMISOR_TTL_MS) return hit.emisor;

    /* Respaldo con lo que ya trae la sesión, por si el API no responde */
    const base: Emisor = {
      nombre: session?.negocioName || "BookMy",
      nit: null,
      telefono: null,
      email: null,
      web: null,
      logo: null,
      sedeNombre: session?.sedeName || null,
      sedeDireccion: null,
      sedeTelefono: null,
    };

    /* La empresa es la DUEÑA DE LA SEDE del ticket, no la de quien mira:
       el superadmin (o un dueño con varias empresas) veía todos los
       tickets con los datos y el logo de su propia empresa. */
    const sedeApi = sede ? await SedesApi.findOne(Number(sede)).catch(() => null) : null;
    const empresaId = sedeApi?.empresaId ? String(sedeApi.empresaId) : session?.negocioId || "";
    const empresa = empresaId ? await EmpresasApi.findOne(Number(empresaId)).catch(() => null) : null;

    const emisor: Emisor = {
      nombre: empresa?.nombre || base.nombre,
      nit: empresa?.nit ?? null,
      telefono: empresa?.telefono ?? null,
      email: empresa?.email ?? null,
      web: empresa?.webUrl ?? null,
      /* El logo que la empresa configuró, ya como URL completa */
      logo: fotoUrl(empresa?.logo) ?? null,
      sedeNombre: sedeApi?.nombre || (sede ? null : base.sedeNombre),
      sedeDireccion: sedeApi?.direccion ?? null,
      sedeTelefono: sedeApi?.telefono ?? null,
    };

    emisorCache.set(keySede, { emisor, ts: Date.now() });
    return emisor;
  },

  /** Limpia la caché (tras editar la empresa en Configuración) */
  invalidate() {
    emisorCache.clear();
  },
};

/* ============================================================
   FacturasController
   Una factura por cada pago real — GET /payments/filter, con el
   alcance (sede/empresa) resuelto según el rol de la sesión, ya que
   el endpoint no valida token/rol por sí mismo.
============================================================ */
export const FacturasController = {
  /**
   * Envía la factura por correo al cliente — POST /email/send-invoice.
   * El backend genera su propio PDF con estas líneas y lo adjunta.
   * @param email Destino (por defecto, el correo del cliente).
   */
  async enviarPorCorreo(
    f: Factura,
    email: string,
    sede: string,
    /** PDF ya generado por el panel: el backend solo lo adjunta (sin Puppeteer). */
    pdf?: { archivo: File; negocio: string },
  ): Promise<void> {
    if (pdf) {
      const form = new FormData();
      form.append("pdf", pdf.archivo, pdf.archivo.name);
      form.append("email", email.trim());
      if (f.cliente) form.append("clientName", f.cliente);
      if (pdf.negocio) form.append("negocio", pdf.negocio);
      form.append("numero", String(f.id));
      try {
        await http.postForm(EP.emailSendInvoicePdf, form);
        return;
      } catch (e) {
        /* Backend sin la ruta nueva todavía: se usa la de siempre */
        if (!(e instanceof ApiError && e.status === 404)) throw e;
      }
    }
    const services = f.items.map((it) => ({
      name: it.concepto,
      qty: it.cantidad,
      price: it.precio,
      total: Number((it.precio * it.cantidad).toFixed(2)),
    }));
    const subtotal = Number(services.reduce((s, it) => s + it.total, 0).toFixed(2));
    await http.post(EP.emailSendInvoice, {
      email: email.trim(),
      clientName: f.cliente,
      sede: sede || f.sedeNombre || "—",
      services,
      subtotal,
      total: f.total,
    });
  },

  /**
   * Manda una o varias facturas a la DIAN — POST /payments/dian/enviar.
   * Devuelve los grupos creados (uno por negocio).
   */
  async enviarDian(apiIds: number[]): Promise<ApiEnvioDian[]> {
    return http.post<ApiEnvioDian[]>(EP.dianEnviar, { paymentIds: apiIds });
  },

  /** Grupos enviados a la DIAN, con sus facturas — GET /payments/dian/envios. */
  async enviosDian(filtros: { empresaId?: string; sedeId?: string } = {}): Promise<ApiEnvioDian[]> {
    const q = new URLSearchParams();
    if (filtros.empresaId) q.set("empresaId", filtros.empresaId);
    if (filtros.sedeId) q.set("sedeId", filtros.sedeId);
    const qs = q.toString();
    return http.get<ApiEnvioDian[]>(EP.dianEnvios + (qs ? `?${qs}` : ""));
  },

  /** Pendiente → Pagado — PATCH /payments/:id/marcar-pagado. */
  async marcarPagado(apiId: number): Promise<void> {
    await PaymentsApi.marcarPagado(apiId);
  },

  /** Pasa un ticket a factura — PATCH /payments/:id/facturar. */
  async pasarAFactura(apiId: number): Promise<void> {
    await PaymentsApi.facturar(apiId);
  },

  /**
   * Añade un concepto adicional a la factura — POST /payments/:id/items.
   * El total lo recalcula SIEMPRE el backend (tarifa del servicio + adicionales),
   * así que aquí no se suma nada a mano.
   */
  async anadirAdicional(
    apiId: number,
    datos: { concepto: string; cantidad: number; precioUnitario: number; moneda?: string },
  ): Promise<void> {
    await PaymentsApi.addItem(apiId, datos);
  },

  /** Quita un adicional — DELETE /payments/items/:itemId. */
  async quitarAdicional(itemId: number): Promise<void> {
    await PaymentsApi.removeItem(itemId);
  },

  /** Adicionales actuales de una factura — GET /payments/:id/items. */
  async adicionales(apiId: number) {
    return PaymentsApi.items(apiId);
  },

  /**
   * Facturas de la sesión — una por pago, de la más reciente a la
   * más antigua. El alcance de sedes a consultar depende del rol:
   * superadmin (todo o lo elegido), owner (su empresa) o admin (su sede).
   * @param session  Sesión activa (decide qué userId/sedeId se piden).
   * @param filtros  Incluye los selectores de empresa/sede, si aplican.
   * @param language Idioma para resolver nombres de servicio.
   * @param moneda   Moneda del país de la empresa (ES → EUR, CO → COP). La
   *                 aporta la vista, que es quien conoce el país: el pago del
   *                 backend no trae moneda y antes se cableaba EUR, así que un
   *                 negocio colombiano veía sus pesos en euros en el PDF.
   */
  async list(
    session: Session | null,
    filtros: FiltrosFactura = {},
    language = "es",
    moneda: string,
  ): Promise<Factura[]> {
    if (!session) return [];
    const sedeIds = await resolverSedesConsulta(session, filtros);

    let pagos: ApiPaymentFiltered[] = [];
    if (sedeIds === undefined) {
      pagos = await PaymentsApi.filter({}).catch(() => []);
    } else if (sedeIds.length > 0) {
      const lotes = await Promise.all(
        sedeIds.map((sedeId) => PaymentsApi.filter({ sedeId }).catch(() => [] as ApiPaymentFiltered[]))
      );
      pagos = lotes.flat();
    }

    return pagos
      .map((p) => facturaDesdePago(p, language, moneda))
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
  },

  /** Búsqueda libre (ID, Cliente o Servicio) + Fecha, sobre el listado ya acotado por sede/empresa */
  async search(
    session: Session | null,
    f: FiltrosFactura,
    language = "es",
    moneda: string,
  ): Promise<Factura[]> {
    const all = await this.list(session, f, language, moneda);
    return all.filter(
      (x) =>
        (!f.q || match(x.id, f.q) || match(x.cliente, f.q) || match(x.servicio, f.q)) &&
        (!f.fecha || x.fecha === f.fecha)
    );
  },

  /** Totales del listado mostrado (tarjetas de resumen) */
  resumen(lista: Factura[]) {
    const total = lista.reduce((s, f) => s + f.total, 0);
    const cobrado = lista.filter((f) => f.estado === "pagado").reduce((s, f) => s + f.total, 0);
    const pendiente = lista.filter((f) => f.estado === "pendiente").reduce((s, f) => s + f.total, 0);
    return { emitidas: lista.length, total, cobrado, pendiente };
  },

  /**
   * Factura manual: no todo lo cobrado pasa por el asistente de reservas
   * (un cliente sin cita previa, algo que se cobró fuera del sistema y hay
   * que dejar registrado…). No existe un endpoint de "factura suelta": se
   * crea la cita que la origina — en el mismo instante, ya COMPLETED — y
   * el backend genera su Payment automáticamente (igual que la reserva
   * normal, ver AppointmentService.create → PaymentService.createPayment).
   * `fecha`/`hora` son locales (no UTC): el patrón `${fecha}T${hora}:00.000Z`
   * es el mismo que usa BookingWizardController, para que la hora que se
   * ve en el formulario sea la misma que queda guardada.
   */
  async crear(input: {
    sedeId: string;
    clienteId: string;
    servicioId: string;
    profesionalId: string;
    fecha: string;       // yyyy-mm-dd
    hora: string;        // HH:mm
    duracion: number;    // minutos
    precio: number;
    metodoPago: "efectivo" | "tarjeta";
    tarjeta?: { numero: string; vencimiento: string; cvv: string };
    /** Líneas libres (detalle + precio) que se suman al servicio. */
    conceptos?: { detalle: string; precio: number }[];
    /** «Otro servicio»: concepto escrito a mano en vez de un servicio del catálogo */
    otroConcepto?: string;
  }): Promise<{ id: number; conceptosFallidos: number }> {
    if (input.otroConcepto) {
      const pago = await PaymentsApi.cobroOtro({
        sedeId: Number(input.sedeId),
        userId: Number(input.clienteId),
        profesionalId: Number(input.profesionalId),
        concepto: input.otroConcepto.trim(),
        precio: input.precio,
        fecha: input.fecha,
        hora: input.hora,
        duracion: input.duracion,
        metodo: input.metodoPago === "tarjeta" ? "CARD" : "CASH",
      });
      let conceptosFallidos = 0;
      for (const c of input.conceptos ?? []) {
        try {
          await PaymentsApi.addItem(pago.id, { concepto: c.detalle, cantidad: 1, precioUnitario: c.precio });
        } catch {
          conceptosFallidos++;
        }
      }
      return { id: pago.id, conceptosFallidos };
    }
    const [hh, mm] = input.hora.split(":").map(Number);
    const finMin = hh * 60 + mm + input.duracion;
    const horaFin = `${String(Math.floor(finMin / 60)).padStart(2, "0")}:${String(finMin % 60).padStart(2, "0")}`;
    const horaInicio = `${input.fecha}T${input.hora}:00.000Z`;

    const paymentMethod: ApiPaymentMethod = input.metodoPago === "tarjeta" ? "CARD" : "CASH";

    const creada = await AppointmentsApi.create({
      fecha: horaInicio,
      horaInicio,
      horaFin: `${input.fecha}T${horaFin}:00.000Z`,
      duracion: input.duracion,
      estado: "COMPLETED",
      sedeId: Number(input.sedeId),
      serviceId: Number(input.servicioId),
      profesionalId: Number(input.profesionalId),
      userId: Number(input.clienteId),
      paymentMethod,
      paymentAmount: input.precio,
      ...(paymentMethod === "CARD" && input.tarjeta
        ? {
            cardNumber: input.tarjeta.numero,
            expiryDate: input.tarjeta.vencimiento,
            cvv: input.tarjeta.cvv,
          }
        : {}),
    });

    const pago = creada.Payment;
    let conceptosFallidos = 0;
    if (pago) {
      /* Los conceptos libres van como adicionales de la factura; el
         backend los suma al precio que se puso a mano. */
      for (const c of input.conceptos ?? []) {
        try {
          await PaymentsApi.addItem(pago.id, { concepto: c.detalle, cantidad: 1, precioUnitario: c.precio });
        } catch {
          conceptosFallidos++;
        }
      }
      /* Lo que se factura a mano ya se cobró: en efectivo el pago nace
         reservado (señal del 20 %) y aquí se completa, para que la
         factura salga pagada y no pendiente. */
      if (pago.status === "RESERVED") {
        await PaymentsApi.confirm(pago.id).catch(() => undefined);
      }
    }
    return { id: creada.id, conceptosFallidos };
  },
};

/* ============================================================
   NuevaFacturaController
   Opciones del formulario de alta manual (sede → cliente/servicio/
   profesional): reutiliza exactamente las mismas fuentes que el
   asistente de reservas, para no duplicar reglas de alcance por rol.
============================================================ */
export const NuevaFacturaController = {
  /** Cliente del negocio (o de toda la plataforma para superadmin). */
  buscarClientes(query: string, empresaId?: string) {
    return BookingController.searchClientes(query, empresaId);
  },

  async servicios(sedeId: string, language = "es"): Promise<ApiService[]> {
    return ServicesApi.findBySede(Number(sedeId), language).catch(() => []);
  },

  async profesionales(sedeId: string): Promise<ApiProfesional[]> {
    return ProfesionalesApi.findBySede(Number(sedeId)).catch(() => []);
  },

  /** Tarifas del servicio elegido, para que el formulario sugiera precio/duración. */
  precios(servicio: ApiService): ApiPrice[] {
    return servicio.prices || [];
  },
};

/* ============================================================
   FiltroFacturasController
   Opciones de los selectores de empresa/sede del Toolbar, según
   el rol de la sesión (ver resolverSedesConsulta arriba).
============================================================ */
export interface OpcionFiltro {
  id: string;
  nombre: string;
}

export const FiltroFacturasController = {
  /** Empresas para el selector — solo tiene sentido para superadmin. */
  async empresas(session: Session | null): Promise<OpcionFiltro[]> {
    if (session?.role !== "superadmin") return [];
    const list = await EmpresasApi.findAll().catch(() => []);
    return (list || []).map((e) => ({ id: String(e.id), nombre: e.nombre }));
  },

  /**
   * Sedes para el selector, según el rol:
   *  · admin      → [] (su sede ya está fija, no hay nada que elegir).
   *  · owner      → las sedes de su propia empresa.
   *  · superadmin → las sedes de la empresa elegida, o todas si no eligió ninguna.
   */
  async sedes(session: Session | null, empresaId?: string): Promise<OpcionFiltro[]> {
    if (!session || session.role === "admin") return [];

    if (session.role === "owner") {
      const list = await SedesApi.findByEmpresa(Number(session.negocioId)).catch(() => []);
      return (list || []).map((s) => ({ id: String(s.id), nombre: s.nombre }));
    }

    const list = empresaId
      ? await SedesApi.findByEmpresa(Number(empresaId)).catch(() => [])
      : await SedesApi.findAll().catch(() => []);
    return (list || []).map((s) => ({ id: String(s.id), nombre: s.nombre }));
  },
};

/* ============================================================
   CategoriasGastoController
   GET/POST/DELETE /categorias-gasto — base del sistema (empresaId
   null) + propias de la empresa de la sesión, resueltas en el
   backend a partir del AdminProfile del usuario autenticado.
============================================================ */
export const CategoriasGastoController = {
  /** Base + propias de la empresa de la sesión, base primero y luego alfabético */
  async list(): Promise<CategoriaGasto[]> {
    const rows = await CategoriasGastoApi.findAll().catch(() => []);
    return (rows || [])
      .map((c) => ({ id: String(c.id), nombre: c.nombre, esBase: c.isBase }))
      .sort((a, b) => (a.esBase !== b.esBase ? (a.esBase ? -1 : 1) : a.nombre.localeCompare(b.nombre)));
  },

  /** Solo las propias (no base) — para el listado de "tus categorías" */
  async propias(): Promise<CategoriaGasto[]> {
    return (await this.list()).filter((c) => !c.esBase);
  },

  /**
   * Crea una categoría propia de la empresa de la sesión.
   * Lanza si el backend la rechaza (nombre vacío, duplicada, etc.) —
   * el llamador debe mostrar `err.message`.
   */
  async create(nombre: string): Promise<CategoriaGasto> {
    const limpio = nombre.trim().replace(/\s+/g, " ");
    const creada = await CategoriasGastoApi.create(limpio);
    return { id: String(creada.id), nombre: creada.nombre, esBase: creada.isBase };
  },

  /** Elimina una categoría propia (el backend rechaza las base con 403) */
  async remove(id: string): Promise<void> {
    await CategoriasGastoApi.remove(Number(id));
  },
};

/* ============================================================
   GastosController
   GET /gastos/filter, POST/PATCH/DELETE /gastos, POST /gastos/upload.
   Mismo criterio de alcance por rol que FacturasController.
============================================================ */

/** Nombre de archivo a partir de una URL (última porción del path) */
function nombreArchivoDeUrl(url: string): string {
  try {
    const limpio = url.split("?")[0].split("#")[0];
    return decodeURIComponent(limpio.substring(limpio.lastIndexOf("/") + 1)) || "comprobante";
  } catch {
    return "comprobante";
  }
}

/** ¿El comprobante es un PDF? (para no renderizarlo como <img>) */
export function esTicketPdf(url: string | null | undefined): boolean {
  return !!url && /\.pdf(\?.*)?$/i.test(url);
}

/** Fila de /gastos/filter → Gasto de la tabla */
function gastoDesdeApi(g: ApiGasto): Gasto {
  /* ticketUrl llega absoluta con SFTP activo ("https://bookmy.es/...") o
     relativa si el backend guarda en local ("/uploads/gastos/..."); se
     quita la barra inicial para que fotoUrl() no genere una doble. */
  const ticket = g.ticketUrl ? fotoUrl(g.ticketUrl.replace(/^\//, "")) : null;
  return {
    id: String(g.id),
    gasto: g.descripcion,
    categoriaId: String(g.categoriaId),
    categoria: g.categoria?.nombre || "—",
    fecha: (g.fecha || "").slice(0, 10),
    ticket,
    ticketNombre: g.ticketUrl ? nombreArchivoDeUrl(g.ticketUrl) : undefined,
    total: Number(g.total || 0),
    sedeId: String(g.sedeId),
    proveedor: g.proveedor || "",
    estado: g.estado === "PENDIENTE" ? "PENDIENTE" : "PAGADO",
  };
}

export const GastosController = {
  /**
   * Gastos de la sesión, de más reciente a más antiguo. El alcance de
   * sedes a consultar depende del rol (ver resolverSedesConsulta).
   */
  async list(session: Session | null, filtros: FiltrosGasto = {}): Promise<Gasto[]> {
    if (!session) return [];
    const sedeIds = await resolverSedesConsulta(session, filtros);

    let rows: ApiGasto[] = [];
    if (sedeIds === undefined) {
      rows = await GastosApi.filter({}).catch(() => []);
    } else if (sedeIds.length > 0) {
      const lotes = await Promise.all(
        sedeIds.map((sedeId) => GastosApi.filter({ sedeId }).catch(() => [] as ApiGasto[]))
      );
      rows = lotes.flat();
    }

    return rows.map(gastoDesdeApi).sort((a, b) => b.fecha.localeCompare(a.fecha));
  },

  /** Filtrado por columnas (Gasto, Categoría, Fecha) sobre el listado ya acotado por sede/empresa */
  async search(session: Session | null, f: FiltrosGasto): Promise<Gasto[]> {
    const all = await this.list(session, f);
    return all.filter(
      (g) =>
        (match(g.gasto, f.gasto) || match(g.proveedor, f.gasto)) &&
        (!f.categoriaId || g.categoriaId === f.categoriaId) &&
        (!f.fecha || g.fecha === f.fecha)
    );
  },

  /**
   * Crea un gasto — si hay comprobante lo sube primero (POST /gastos/upload)
   * y luego crea el gasto (POST /gastos) con la URL resultante.
   * @param sedeId Sede a la que se factura el gasto (fija para admin de sede,
   *   elegida en el formulario para owner/superadmin).
   */
  async create(input: {
    gasto: string;
    categoriaId: string;
    fecha: string;
    total: number;
    sedeId: string;
    ticket?: File | null;
    proveedor?: string;
    estado?: "PAGADO" | "PENDIENTE";
  }): Promise<Gasto> {
    let ticketUrl: string | undefined;
    if (input.ticket) {
      const subida = await GastosApi.upload(input.ticket);
      ticketUrl = subida.fileUrl;
    }
    const creado = await GastosApi.create({
      descripcion: input.gasto,
      total: input.total,
      fecha: input.fecha,
      categoriaId: Number(input.categoriaId),
      sedeId: Number(input.sedeId),
      ticketUrl,
      /* Solo si se rellenan: un backend sin la migración rechaza campos de más */
      ...(input.proveedor?.trim() ? { proveedor: input.proveedor.trim() } : {}),
      ...(input.estado === "PENDIENTE" ? { estado: "PENDIENTE" as const } : {}),
    });
    return gastoDesdeApi(creado);
  },

  async remove(id: string): Promise<void> {
    await GastosApi.remove(Number(id));
  },

  /** ¿Hay gastos usando esta categoría? (bloquea su eliminación en el front) */
  async usaCategoria(session: Session | null, categoriaId: string): Promise<boolean> {
    const all = await this.list(session, {});
    return all.some((g) => g.categoriaId === categoriaId);
  },

  /** Totales del listado mostrado (tarjetas de resumen) */
  resumen(lista: Gasto[]) {
    const total = lista.reduce((s, g) => s + g.total, 0);
    const categorias = new Set(lista.map((g) => g.categoriaId)).size;
    /* Últimos 30 días (incluido hoy) */
    const desde = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
    const ultimoMes = lista.filter((g) => g.fecha >= desde).reduce((s, g) => s + g.total, 0);
    /* Categoría en la que más se gastó */
    const porCategoria = new Map<string, number>();
    for (const g of lista) porCategoria.set(g.categoria, (porCategoria.get(g.categoria) || 0) + g.total);
    const principal = Array.from(porCategoria).sort((a, b) => b[1] - a[1])[0] ?? null;
    return {
      total,
      registros: lista.length,
      promedio: lista.length ? total / lista.length : 0,
      categorias,
      ultimoMes,
      categoriaPrincipal: principal ? { nombre: principal[0], total: principal[1] } : null,
    };
  },
};
