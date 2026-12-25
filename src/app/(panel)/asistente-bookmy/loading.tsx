"use client";
/* Esqueleto del Asistente Bookmy mientras llega la ruta. La ruta enseña
   una pantalla por rol (page.tsx) y cada una tiene el suyo: el mismo que
   pinta ella mientras carga, para que al llegar no se mueva nada. Es de
   cliente para saber el rol: el layout del panel no pinta ninguna ruta
   hasta haber leído la sesión, así que aquí ya se sabe. */
import { useSession } from "@/context/SessionContext";
import Esqueleto from "./Esqueleto";
import EsqueletoNegocio from "./EsqueletoNegocio";

export default function Loading() {
  const rol = useSession().session?.role;
  if (rol === "superadmin") return <Esqueleto />;
  if (rol === "owner" || rol === "admin") return <EsqueletoNegocio />;
  return null;
}
