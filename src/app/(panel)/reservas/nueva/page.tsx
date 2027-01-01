"use client";
/* ============================================================
   Nueva reserva — flujo secuencial de agendado
   ------------------------------------------------------------
   Pasos validados en orden (la lógica de navegación se conserva;
   la apariencia de asistente/wizard se eliminó por completo):

     1 Sede (tarjetas + mapa) → 2 Cliente (catálogo en grid) →
     3 Profesional (carrusel) → 4 Servicio (acordeón por categoría)
     → 5 Fecha (calendario del módulo Calendario, ancho completo)
     → 6 Hora → 7 Confirmación (comprobante tipo factura)

   · Cada paso carga sus datos bajo demanda (lazy) vía
     BookingController, que cachea para no duplicar solicitudes;
     la selección persiste al navegar entre pasos.
   · Al crear la reserva: mensaje de éxito, limpieza del estado,
     invalidación de consultas y redirección al Dashboard.
============================================================ */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DIAS_AGENDABLES, ROUTES, fmtFechaLarga } from "@/constants";
import type { ClienteOpcion, CategoriaServicios, MetodoPago, SedeOpcion, SlotHora } from "@/models";
import {
  BookingController, ErrorRequiereContinuacion, contactoDeBusqueda,
  type DatosContinuacion,
} from "@/controllers/BookingController";
import { zonaHHmm } from "@/lib/timezone";
import { FestivosApi } from "@/api/modules";
import { useBooking, BOOKING_STEPS, type BookingStep } from "@/context/BookingContext";
import { useSession } from "@/context/SessionContext";
import { useI18n } from "@/i18n";
import { useUi } from "@/context/UiContext";
import { useData } from "@/hooks/useData";
import Panel, { PanelHead } from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { SearchBox } from "@/components/ui/Toolbar";
import CalendarGrid from "@/components/ui/CalendarGrid";
import { ErrorBox, Loading } from "@/components/reservas/booking/Feedback";
import { ProgressHeader } from "@/components/reservas/booking/ProgressHeader";
import SedeSelector from "@/components/reservas/booking/SedeSelector";
import ClienteGrid from "@/components/reservas/booking/ClienteGrid";
import NuevoClienteModal from "@/components/clientes/NuevoClienteModal";
import ProfesionalCarousel from "@/components/reservas/booking/ProfesionalCarousel";
import ServicioAccordion from "@/components/reservas/booking/ServicioAccordion";
import SlotPicker from "@/components/reservas/booking/SlotPicker";
import ReciboConfirmacion, { type CardDraft } from "@/components/reservas/booking/ReciboConfirmacion";
import styles from "@/components/reservas/booking/booking.module.css";

/** Idioma con el que el backend traduce servicios (flujo en español) */
const IDIOMA_SERVICIOS = "es";

export default function NuevaReservaPage() {
  const router = useRouter();
  const { session } = useSession();
  const { t } = useI18n();
  const { toast, confirm } = useUi();
  const booking = useBooking();
  const { draft } = booking;

  /* ── Contexto de empresa (estado global / sesión) ───────── */
  const empresaId = draft.empresaId || session?.negocioId || "";
  const empresaNombre = draft.empresaNombre || session?.negocioName || "—";

  /* ── Sedes de la empresa (paso 1) ───────────────────────── */
  const { data: sedes, loading: lSedes, error: eSedes } = useData<SedeOpcion[]>(
    () => (empresaId ? BookingController.getSedes(empresaId) : Promise.resolve([])),
    [empresaId],
    []
  );

  /* Un usuario de sede solo ve (y agenda en) su propia sede */
  const sedesVisibles = useMemo(
    () => (session?.sedeId ? sedes.filter((s) => s.id === session.sedeId) : sedes),
    [sedes, session?.sedeId]
  );

  const elegirSede = useCallback((id: string) => {
    const sede = sedes.find((s) => s.id === id);
    if (sede) booking.setSede({ empresaId, empresaNombre, sede });
  }, [sedes, empresaId, empresaNombre, booking]);

  /* Autoselección: sede fija del usuario de sede, o única sede */
  useEffect(() => {
    if (draft.sedeId || !empresaId || sedesVisibles.length === 0) return;
    const fija = session?.sedeId
      ? sedesVisibles.find((s) => s.id === session.sedeId)
      : sedesVisibles.length === 1 ? sedesVisibles[0] : null;
    if (fija) booking.setSede({ empresaId, empresaNombre, sede: fija });
  }, [sedesVisibles, draft.sedeId, empresaId, empresaNombre, session?.sedeId, booking]);

  /* Hidratación: si la sede llegó solo como id (Administración de
     Empresas), completar el objeto en cuanto carguen las sedes */
  useEffect(() => {
    if (!draft.sedeId || draft.sede?.id === draft.sedeId) return;
    const sede = sedes.find((s) => s.id === draft.sedeId);
    if (sede) booking.setSede({ empresaId, empresaNombre, sede });
  }, [sedes, draft.sedeId, draft.sede?.id, empresaId, empresaNombre, booking]);

  /* ── Navegación secuencial validada (lógica conservada) ─── */
  const [stepIdx, setStepIdx] = useState(0);
  const step: BookingStep = BOOKING_STEPS[stepIdx];
  const maxReachable = BOOKING_STEPS.indexOf(booking.firstIncompleteStep());
  const goto = useCallback(
    (i: number) => { if (i <= maxReachable) setStepIdx(i); },
    [maxReachable]
  );
  const next = useCallback(() => goto(stepIdx + 1), [goto, stepIdx]);
  const prev = useCallback(() => setStepIdx((i) => Math.max(0, i - 1)), []);

  /* Resumen de selección para el encabezado de progreso */
  const stepDefs = useMemo(() => {
    const resumen: Record<BookingStep, string | null> = {
      sede: draft.sedeNombre,
      cliente: draft.cliente?.nombre ?? null,
      profesional: draft.profesional?.nombre ?? null,
      servicio: draft.servicio?.nombre ?? null,
      fecha: draft.fecha ? fmtFechaLarga(draft.fecha) : null,
      hora: draft.slot?.hora ?? null,
      confirmar: null,
    };
    return BOOKING_STEPS.map((id) => ({
      id,
      label: t(`booking.steps.${id}`),
      resumen: resumen[id],
    }));
  }, [t, draft.sedeNombre, draft.cliente?.nombre, draft.profesional?.nombre, draft.servicio?.nombre, draft.fecha, draft.slot?.hora]);

  /* ── Datos por paso (lazy + caché en el controlador) ───── */
  const [query, setQuery] = useState("");
  /* El negocio va en la petición porque el superadmin ve a todos los
     clientes de la plataforma: sin acotarlo, en este paso le saldrían
     los de cualquier otro negocio. Al resto el backend ya les devuelve
     solo los suyos. */
  const { data: clientes, loading: lC, error: eC } = useData(
    () => (step === "cliente"
      ? BookingController.searchClientes(query, empresaId)
      : Promise.resolve([])),
    [query, step, empresaId],
    []
  );

  /* ── Cliente de fuera de la cartera del negocio ─────────── */
  /* Se guarda junto al término con el que se encontró: así deja de salir
     en cuanto se busca otra cosa, pero sigue a la vista si ya se eligió
     para la reserva (si no, al borrar el buscador desaparecía la tarjeta
     del cliente seleccionado). */
  const [externo, setExterno] = useState<{ termino: string; cliente: ClienteOpcion | null; creado?: boolean } | null>(null);
  /* Alta de un cliente que no existe, sin salir del asistente */
  const [creandoCliente, setCreandoCliente] = useState(false);
  const onClienteCreado = (c: ClienteOpcion) => {
    /* Se muestra en el grid (como uno traído de fuera) y queda elegido.
       `creado` evita el aviso «lo hemos traído por su correo o su
       teléfono», que es para los que se buscan fuera, no para uno nuevo. */
    setExterno({ termino: query.trim(), cliente: c, creado: true });
    booking.setCliente(c);
  };
  const [buscandoFuera, setBuscandoFuera] = useState(false);

  const termino = query.trim();
  /* Solo se puede buscar fuera por correo o teléfono completos: la
     búsqueda del backend es exacta para que nadie recorra la cartera de
     los demás negocios. */
  const sePuedeBuscarFuera = contactoDeBusqueda(query) !== null;
  const buscadoAhora = externo?.termino === termino;
  const clienteDeFuera =
    externo?.cliente && (buscadoAhora || externo.cliente.id === draft.cliente?.id)
      ? externo.cliente
      : null;

  const clientesVisibles = useMemo(() => {
    if (!clienteDeFuera || clientes.some((c) => c.id === clienteDeFuera.id)) return clientes;
    return [clienteDeFuera, ...clientes];
  }, [clientes, clienteDeFuera]);

  const buscarFuera = useCallback(async () => {
    const valor = query.trim();
    setBuscandoFuera(true);
    try {
      setExterno({ termino: valor, cliente: await BookingController.buscarClientePorContacto(valor) });
    } catch (e) {
      /* Un 404 no llega aquí: el controlador lo traduce a «no existe». */
      toast(e instanceof Error ? e.message : t("booking.clientOutsideNotFound", { termino: valor }), "error");
    } finally {
      setBuscandoFuera(false);
    }
  }, [query, toast, t]);

  const { data: profesionales, loading: lP, error: eP } = useData(
    () => (draft.sedeId && step === "profesional"
      ? BookingController.getProfesionales(draft.sedeId)
      : Promise.resolve([])),
    [draft.sedeId, step],
    []
  );

  /* Servicios del profesional agrupados por categoría
     (GET /profesionales/:id/detalle?lang=es) */
  const { data: categorias, loading: lS, error: eS } = useData<CategoriaServicios[]>(
    () => (draft.profesional && step === "servicio"
      ? BookingController.getServiciosPorCategoria(draft.profesional.id, IDIOMA_SERVICIOS)
      : Promise.resolve([])),
    [draft.profesional?.id, step],
    []
  );

  const maxDate = useMemo(() => {
    const d = new Date(); d.setDate(d.getDate() + DIAS_AGENDABLES); return d;
  }, []);

  const { data: blockedDays, loading: lF, error: eF } = useData(
    () => (draft.sedeId && draft.profesional && draft.servicio && step === "fecha"
      ? BookingController.getDiasNoDisponibles(draft.profesional.id, draft.sedeId, draft.servicio.duracion)
      : Promise.resolve(new Set<string>())),
    [draft.profesional?.id, draft.servicio?.id, step],
    new Set<string>()
  );

  /* Festivos de la sede elegida (nacionales, de su comunidad o
     departamento y de su municipio). Se piden dos años porque se agenda
     hasta DIAS_AGENDABLES vista y se puede cruzar el cambio de año. Un
     festivo no se puede reservar: sale marcado en rojo y bloqueado. */
  const { data: diasFestivos } = useData(
    async () => {
      if (!draft.sedeId) return [];
      const anio = new Date().getFullYear();
      const sedeId = Number(draft.sedeId);
      const [esteAnio, siguiente] = await Promise.all([
        FestivosApi.findAll({ anio, sedeId }).catch(() => []),
        FestivosApi.findAll({ anio: anio + 1, sedeId }).catch(() => []),
      ]);
      return [...esteAnio, ...siguiente];
    },
    [draft.sedeId],
    [],
  );

  const festivos = useMemo(
    () => Object.fromEntries((diasFestivos || []).map((f) => [f.fecha.slice(0, 10), f.nombre])),
    [diasFestivos],
  ) as Record<string, string>;

  /** Bloquea días pasados, festivos, fuera de la ventana o sin franjas libres */
  const esFechaBloqueada = useCallback((fecha: string) => {
    const [y, m, d] = fecha.split("-").map(Number);
    const dia = new Date(y, m - 1, d);
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    return dia < hoy || dia > maxDate || blockedDays.has(fecha) || fecha in festivos;
  }, [blockedDays, maxDate, festivos]);

  /* Si la fecha ya elegida resulta ser festivo (los festivos llegan
     después, o venía de antes), se quita para no poder seguir con ella. */
  useEffect(() => {
    if (draft.fecha && draft.fecha in festivos) booking.setFecha(null);
  }, [draft.fecha, festivos]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: slots, loading: lH, error: eH } = useData(
    () => (draft.sedeId && draft.profesional && draft.servicio && draft.fecha && step === "hora"
      ? BookingController.getSlotsDisponibles(draft.profesional.id, draft.sedeId, draft.fecha, draft.servicio.duracion)
      : Promise.resolve([] as SlotHora[])),
    [draft.profesional?.id, draft.fecha, draft.servicio?.id, step],
    [] as SlotHora[]
  );

  /* ── Confirmación ──────────────────────────────────────── */
  const [card, setCard] = useState<CardDraft>({ number: "", expiry: "", cvv: "" });
  const onCardChange = useCallback(
    (patch: Partial<CardDraft>) => setCard((c) => ({ ...c, ...patch })),
    []
  );
  const onMetodoPago = useCallback(
    (m: MetodoPago) => booking.patch({ metodoPago: m }),
    [booking]
  );
  const [saving, setSaving] = useState(false);
  const needsCard = draft.metodoPago === "tarjeta";

  /**
   * El servicio no entra completo antes del cierre pero admite partirse:
   * se le cuentan al cliente las dos partes y, si acepta, se reenvía el
   * MISMO payload a /appointments/con-continuacion.
   */
  const pedirContinuacion = useCallback((c: DatosContinuacion) => {
    const p = c.proximoDiaDisponible;
    confirm({
      title: t("booking.continuacionTitulo"),
      message: t("booking.continuacionMsg", {
        finHoy: zonaHHmm(new Date(c.horaFinHoySugerida)),
        minutosHoy: c.minutosDisponiblesHoy,
        restante: c.duracionRestante,
        fecha: fmtFechaLarga(p.fecha),
        inicio: zonaHHmm(new Date(p.horaInicio)),
        fin: zonaHHmm(new Date(p.horaFin)),
      }),
      confirmLabel: t("booking.continuacionConfirmar"),
      onConfirm: async () => {
        setSaving(true);
        try {
          const { partes } = await BookingController.crearConContinuacion({
            ...draft, card: needsCard ? card : undefined,
          });
          booking.reset();
          BookingController.invalidateAll();
          /* Si para entonces ya se liberó un hueco, el backend devuelve una
             sola cita en vez de las dos partes. */
          toast(partes.length > 1 ? t("booking.continuacionCreada") : t("booking.created"), "success");
          router.push(ROUTES.dashboard);
        } catch (e) {
          toast(e instanceof Error ? e.message : t("booking.incomplete"), "error");
        } finally {
          setSaving(false);
        }
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, needsCard, card, booking, confirm, toast, t, router]);

  const confirmar = useCallback(async () => {
    if (!draft.metodoPago) { toast(t("booking.pickPayment"), "error"); return; }
    if (needsCard && (!card.number || !card.expiry || !card.cvv)) {
      toast(t("booking.fillCard"), "error");
      return;
    }
    setSaving(true);
    try {
      const { payment } = await BookingController.crear({ ...draft, card: needsCard ? card : undefined });
      /* Finalización: éxito + limpiar estado + invalidar consultas
         + redirección automática al Dashboard principal */
      booking.reset();
      BookingController.invalidateAll();
      toast(t("booking.created"), "success");

      /* Transferencia (Wise): no hay pasarela que abrir — el pago queda
         pendiente hasta que Bookmy confirme la llegada a su cuenta. Se le
         muestran los datos al cliente antes de salir de la pantalla, porque
         después de redirigir ya no están disponibles. */
      const cuenta = payment?.bankResponse?.cuenta;
      if (payment?.method === "WISE") {
        confirm({
          title: t("booking.wiseTransferTitle"),
          message: cuenta
            ? [
                `IBAN: ${cuenta.iban}`,
                `Titular: ${cuenta.titular}`,
                `Referencia: ${payment.bankResponse?.referencia ?? ""}`,
                `Monto: ${payment.bankResponse?.monto ?? payment.totalAmount} ${payment.bankResponse?.moneda ?? "EUR"}`,
              ].join("\n")
            : t("booking.wiseTransferNoAccount"),
          confirmLabel: t("common.understood"),
          onConfirm: () => router.push(ROUTES.dashboard),
        });
        return;
      }

      router.push(ROUTES.dashboard);
    } catch (e) {
      /* No es un fallo: el servicio se puede hacer en dos días */
      if (e instanceof ErrorRequiereContinuacion) {
        pedirContinuacion(e.continuacion);
        return;
      }
      const msg = e instanceof Error ? e.message : "";
      if (msg === "SLOT_TAKEN") {
        toast(t("booking.slotTaken"), "error");
        booking.setSlot(null);
        setStepIdx(BOOKING_STEPS.indexOf("hora"));
      } else {
        toast(msg || t("booking.incomplete"), "error");
      }
    } finally {
      setSaving(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, needsCard, card, booking, toast, confirm, t, router, pedirContinuacion]);

  /* ── Render ────────────────────────────────────────────── */
  const canNext =
    (step === "sede" && !!draft.sedeId) ||
    (step === "cliente" && !!draft.cliente) ||
    (step === "profesional" && !!draft.profesional) ||
    (step === "servicio" && !!draft.servicio) ||
    (step === "fecha" && !!draft.fecha) ||
    (step === "hora" && !!draft.slot);

  return (
    <Panel>
      <PanelHead
        title={t("booking.title")}
        sub={t("booking.sub")}
        right={
          <Button variant="ghost" size="sm" onClick={() => router.push(ROUTES.reservas)}>
            {t("booking.backToList")}
          </Button>
        }
      />

      {/* Contexto: empresa activa (y sede una vez elegida) */}
      <div className={styles.contextBar}>
        <span>{t("booking.business")}: <b>{empresaNombre}</b></span>
        {draft.sedeNombre && (
          <span>{t("booking.branch")}: <b>{draft.sedeNombre}</b></span>
        )}
      </div>

      <ProgressHeader
        steps={stepDefs}
        activeIndex={stepIdx}
        maxReachable={maxReachable}
        onSelect={goto}
      />

      <h3 className={styles.stepTitle}>{t(`booking.stepTitle.${step}`)}</h3>

      {/* 1 · Sede — tarjetas con datos + mapa de Google Maps */}
      {step === "sede" && (
        <>
          {eSedes && <ErrorBox>{eSedes}</ErrorBox>}
          {lSedes ? <Loading label={t("booking.loading")} /> : sedesVisibles.length === 0 ? (
            <EmptyState icon="mapPin" title={t("booking.noBranchesTitle")} message={t("booking.noBranchesMsg")} />
          ) : (
            <SedeSelector sedes={sedesVisibles} selectedId={draft.sedeId} onSelect={elegirSede} />
          )}
        </>
      )}

      {/* 2 · Cliente — catálogo en grid 4/3/1 (nombre y teléfono) */}
      {step === "cliente" && (
        <>
          <div className={styles.clienteBusqueda}>
            <SearchBox value={query} onChange={setQuery} placeholder={t("booking.clientSearch")} />
            <Button size="sm" variant="ghost" onClick={() => setCreandoCliente(true)}>
              {t("booking.clientCreate")}
            </Button>
          </div>
          {eC && <ErrorBox>{eC}</ErrorBox>}
          {lC ? <Loading label={t("booking.loading")} /> : clientesVisibles.length === 0 ? (
            <>
              <EmptyState icon="users" title={t("booking.noClientsTitle")} message={t("booking.noClientsMsg")} />
              {/* No está entre los clientes del negocio, pero puede existir
                  en la plataforma: con el correo o el teléfono completos se
                  trae sin salir del paso. */}
              {sePuedeBuscarFuera && (
                <div className={styles.contextBar}>
                  {buscadoAhora && !externo?.cliente ? (
                    <>
                      <span className={styles.clienteNoExiste} role="alert">
                        {t("booking.clientOutsideNotFound", { termino })}
                      </span>
                      <Button size="sm" onClick={() => setCreandoCliente(true)}>
                        {t("booking.clientCreateNamed", { termino })}
                      </Button>
                    </>
                  ) : (
                    <>
                      <span>{t("booking.clientOutsideHint")}</span>
                      <Button size="sm" variant="ghost" onClick={buscarFuera} disabled={buscandoFuera}>
                        {buscandoFuera ? "…" : t("booking.clientOutsideSearch", { termino })}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {clienteDeFuera && !externo?.creado && (
                <div className={styles.contextBar}>{t("booking.clientOutsideFound")}</div>
              )}
              <ClienteGrid clientes={clientesVisibles} selectedId={draft.cliente?.id} onSelect={booking.setCliente} />
            </>
          )}
        </>
      )}

      {/* 3 · Profesional — carrusel de tarjetas */}
      {step === "profesional" && (
        <>
          {eP && <ErrorBox>{eP}</ErrorBox>}
          {lP ? <Loading label={t("booking.loading")} /> : profesionales.length === 0 ? (
            <EmptyState icon="user" title={t("booking.noProsTitle")} message={t("booking.noProsMsg")} />
          ) : (
            <ProfesionalCarousel
              profesionales={profesionales}
              selectedId={draft.profesional?.id}
              onSelect={booking.setProfesional}
            />
          )}
        </>
      )}

      {/* 4 · Servicio — acordeón por categoría */}
      {step === "servicio" && (
        <>
          {eS && <ErrorBox>{eS}</ErrorBox>}
          {lS ? <Loading label={t("booking.loading")} /> : categorias.length === 0 ? (
            <EmptyState icon="scissors" title={t("booking.noServicesTitle")} message={t("booking.noServicesMsg")} />
          ) : (
            <ServicioAccordion
              categorias={categorias}
              selectedId={draft.servicio?.id}
              onSelect={booking.setServicio}
            />
          )}
        </>
      )}

      {/* 5 · Fecha — mismo calendario del módulo Calendario, a
             ancho completo, con selección de día habilitada */}
      {step === "fecha" && (
        <>
          {eF && <ErrorBox>{eF}</ErrorBox>}
          {lF ? <Loading label={t("booking.checkingAgenda")} /> : (
            <div className={styles.calendarioFull}>
              <CalendarGrid
                events={{}}
                festivos={festivos}
                selectable
                selectedDate={draft.fecha}
                onSelectDate={booking.setFecha}
                isDateDisabled={esFechaBloqueada}
              />
            </div>
          )}
        </>
      )}

      {/* 6 · Hora — franjas reales disponibles */}
      {step === "hora" && (
        <>
          {eH && <ErrorBox>{eH}</ErrorBox>}
          {lH ? <Loading label={t("booking.checkingAgenda")} /> : slots.length === 0 ? (
            <EmptyState icon="clock" title={t("booking.noSlotsTitle")} message={t("booking.noSlotsMsg")} />
          ) : (
            <SlotPicker slots={slots} selected={draft.slot?.hora} onSelect={booking.setSlot} />
          )}
        </>
      )}

      {/* 7 · Confirmación — comprobante tipo factura */}
      {step === "confirmar" && draft.cliente && draft.profesional && draft.servicio && (
        <ReciboConfirmacion
          empresaNombre={empresaNombre}
          sede={draft.sede}
          sedeNombre={draft.sedeNombre || "—"}
          cliente={draft.cliente}
          profesional={draft.profesional}
          servicio={draft.servicio}
          fecha={draft.fecha}
          hora={draft.slot?.hora ?? null}
          metodoPago={draft.metodoPago}
          onMetodoPago={onMetodoPago}
          card={card}
          onCardChange={onCardChange}
        />
      )}

      {/* Navegación */}
      <div className={styles.navRow}>
        <Button variant="ghost" onClick={prev} disabled={stepIdx === 0 || saving}>
          {t("booking.back")}
        </Button>
        {step === "confirmar" ? (
          <Button onClick={confirmar} disabled={saving}>
            {saving ? "…" : t("booking.confirm")}
          </Button>
        ) : (
          <Button onClick={next} disabled={!canNext}>
            {t("booking.next")}
          </Button>
        )}
      </div>

      <NuevoClienteModal
        open={creandoCliente}
        textoInicial={query}
        empresaId={session?.role === "superadmin" ? empresaId || undefined : undefined}
        onClose={() => setCreandoCliente(false)}
        onCreado={onClienteCreado}
      />
    </Panel>
  );
}
