"use client";
/* ============================================================
   Asistente Bookmy — una ruta, una pantalla por rol
   ------------------------------------------------------------
   · Superadmin: el control (ControlAsistente.tsx).
   · Dueño («owner») y administrador de sede («admin»): el chat del
     negocio (AsistenteNegocio.tsx). Sin Pro ni Platino no llegan
     aquí: el layout del panel enseña el candado de Pro, porque la
     ruta está en RUTAS_DE_PAGO.
   · Empleado: al dashboard (el layout lo lleva luego al suyo).
   Mismo reparto que referidos/page.tsx. Mientras llega la ruta,
   loading.tsx enseña el esqueleto de cada pantalla.
============================================================ */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/constants";
import { useSession } from "@/context/SessionContext";
import ControlAsistente from "./ControlAsistente";
import AsistenteNegocio from "./AsistenteNegocio";

export default function AsistenteBookmyPage() {
  const router = useRouter();
  const { session } = useSession();
  const rol = session?.role;

  useEffect(() => {
    if (rol && rol !== "superadmin" && rol !== "owner" && rol !== "admin") router.replace(ROUTES.dashboard);
  }, [rol, router]);

  if (rol === "superadmin") return <ControlAsistente />;
  if (rol === "owner" || rol === "admin") return <AsistenteNegocio />;
  return null;
}
