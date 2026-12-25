"use client";
/* ============================================================
   Layout del panel — guard de sesión + AppShell (títulos i18n)
============================================================ */
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { esRutaPlatino, moduloDePago, ROUTES } from "@/constants";
import { useSession } from "@/context/SessionContext";
import { useI18n } from "@/i18n";
import { rutaDeLogin } from "@/lib/loginOrigen";
import AppShell from "@/components/layout/AppShell";
import { PageTransition } from "@/components/motion/PageTransition";
import PlanPlatinoLock from "@/components/plan/PlanPlatinoLock";
import PlanProLock from "@/components/plan/PlanProLock";
import ProVenceBanner from "@/components/plan/ProVenceBanner";
import TrialBanner from "@/components/plan/TrialBanner";
import KycBanner from "@/components/kyc/KycBanner";
import Icon from "@/components/ui/Icon";

/** Ruta → clave del diccionario `pages.*` (título/acento del topbar) */
const PAGE_KEY: Record<string, string> = {
  [ROUTES.dashboard]: "dashboard",
  [ROUTES.plan]: "plan",
  [ROUTES.verificacion]: "verificacion",
  [ROUTES.empresas]: "empresas",
  [ROUTES.administradores]: "administradores",
  [ROUTES.reservas]: "reservas",
  [ROUTES.reservaNueva]: "reservas",
  [ROUTES.clientes]: "clientes",
  [ROUTES.prospectos]: "prospectos",
  [ROUTES.segmentos]: "segmentos",
  [ROUTES.facturacion]: "facturacion",
  [ROUTES.gastos]: "gastos",
  [ROUTES.facturasDian]: "facturasDian",
  [ROUTES.facturasElectronicas]: "facturasElectronicas",
  [ROUTES.nomina]: "nomina",
  [ROUTES.planPagar]: "planPagar",
  [ROUTES.membresias]: "membresias",
  [ROUTES.estadisticas]: "estadisticas",
  [ROUTES.servicios]: "servicios",
  [ROUTES.calendario]: "calendario",
  [ROUTES.personal]: "personal",
  [ROUTES.resenas]: "resenas",
  [ROUTES.sedes]: "sedes",
  [ROUTES.stock]: "stock",
  [ROUTES.comunicacion]: "comunicacion",
  [ROUTES.configuracion]: "configuracion",
  [ROUTES.accesos]: "accesos",
  [ROUTES.planMonitoreo]: "planMonitoreo",
  [ROUTES.telemetria]: "telemetria",
  [ROUTES.liquidaciones]: "liquidaciones",
  [ROUTES.referidos]: "referidos",
  [ROUTES.automatizaciones]: "automatizaciones",
  [ROUTES.asistente]: "asistente",
  [ROUTES.ayuda]: "ayuda",
  [ROUTES.contabilidad]: "contabilidad",
  [ROUTES.contabilidadDocumentos]: "contabilidadDocumentos",
};

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const { session, loading } = useSession();
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.replace(rutaDeLogin());
      return;
    }
    // Las especialistas usan su propio panel (excepto configuración y ayuda)
    if (session.role === "employee" && pathname !== ROUTES.configuracion && pathname !== ROUTES.ayuda) {
      router.replace(ROUTES.employeeDashboard);
      return;
    }
    /* Los módulos de pago NO se redirigen: se muestran bloqueados con lo
       que incluye Pro y la oferta de los 30 días (ver más abajo). Devolver
       al dashboard sin explicación no vendía nada. */
  }, [session, loading, pathname, router]);

  if (loading || !session) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        gap: '16px',
        color: '#64748b'
      }}>
        <svg 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="2"
          style={{ width: '32px', height: '32px', animation: 'spin 1s linear infinite' }}
        >
          <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
          <path d="M12 2a10 10 0 0 1 10 10" />
        </svg>
        <p>Cargando...</p>
      </div>
    );
  }

  /* Rutas dinámicas (/sedes/:id/editar) no calzan con PAGE_KEY por
     igualdad exacta — se resuelven por prefijo antes del fallback. */
  const key = PAGE_KEY[pathname]
    || (pathname.startsWith(`${ROUTES.sedes}/`) ? "sedes" : "")
    || (pathname.startsWith(`${ROUTES.accesos}/`) ? "accesos" : "")
    || (pathname.startsWith(`${ROUTES.contabilidad}/`) ? "contabilidad" : "")
    || "dashboard";
  const title = t(`pages.${key}.title`);
  const accent = t(`pages.${key}.accent`);

  /* ¿La ruta es de un módulo de pago que este negocio no tiene? El
     superadmin no pertenece a ninguna empresa, así que lo ve todo. */
  const modulo = moduloDePago(pathname);
  const esPro = session.role === "superadmin" || session.plan?.planEfectivo === "PRO";
  const bloqueado = !!modulo && !esPro;

  /* Contabilidad es de Bookmy Platino y del negocio entero: la ve el dueño
     que lo tiene y el superadmin. A un administrador de sede se le enseña
     la misma pantalla que a quien no lo ha contratado, porque el API
     tampoco le deja entrar. */
  const sinPlatino =
    esRutaPlatino(pathname) &&
    session.role !== "superadmin" &&
    !(session.role === "owner" && session.plan?.platino);

  return (
    <AppShell
      meta={{
        title,
        accent: accent || undefined,
        breadcrumb: t(`nav.${key}`),
      }}
    >
      {/* Aviso del plan: días de prueba, fin de la prueba u oferta. */}
      <TrialBanner />

      {/* Verificación del negocio pendiente o rechazada (solo al dueño) */}
      <KycBanner />

      {/* «Tu plan Pro vence en X días · Actualiza tu pago» (solo al dueño) */}
      <ProVenceBanner />

      {/* El cruce se ata a la ruta (MOTION_SPEC.md §5): al cambiar
          `pathname`, la vista saliente se difumina escalonada mientras
          la entrante ya está cayendo en cascada encima. Las dos
          comparten la misma celda, así que no hay salto de altura.

          Va aquí dentro y no envolviendo al AppShell a propósito: el
          armazón (sidebar, topbar, avisos de plan) NO se re-anima al
          navegar, solo cambia el contenido. */}
      <PageTransition routeKey={pathname}>
        {sinPlatino ? <PlanPlatinoLock /> : bloqueado ? <PlanProLock modulo={modulo!} /> : children}
      </PageTransition>
    </AppShell>
  );
}
