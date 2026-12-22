/* ============================================================
   Asistente Bookmy — lo que mandan los botones de las tarjetas
   ------------------------------------------------------------
   Lógica pura (sin React), aparte de TarjetaAsistente para poder
   probarla sola (pruebas/acciones.test.mjs).

   Un botón de una tarjeta manda dos cosas: un texto, que se ve en
   el chat como si lo hubiera escrito quien usa el chat, y una
   acción (qué tocó y su referencia). El chat de la app y el del
   negocio no aceptan las mismas acciones: el backend rechaza con
   un 400 la que no es de su chat. Por eso cada chat pasa la acción
   por la suya (accionDeLaApp, accionDelNegocio) antes de mandarla.
============================================================ */
import type { ApiAccionAsistente, ApiAccionNegocio } from "@/api/types";

type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

/** Lo que puede mandar un botón de una tarjeta: una acción de la app
    o una del negocio. */
export type AccionTarjeta = ApiAccionAsistente | ApiAccionNegocio;

/** Cómo se portan las tarjetas:
    · app: como en la app del cliente. Es también como se pintan en la
      transcripción del superadmin (sin botones que hagan nada).
    · negocio: el chat del panel del dueño y del admin de sede. Las
      citas se pueden cancelar y mover, y el texto de cada botón nombra
      al cliente. Las tarjetas que solo sirven en la app (el extra y
      los botones que abren pantallas de la app) no mandan nada. */
export type ModoTarjetas = "app" | "negocio";

/** La acción tal como la acepta el chat del negocio, o undefined si es
    de las que solo tiene la app (elegir_opcion, aceptar_extra,
    rechazar_extra). Las tarjetas del negocio no las mandan: esto es la
    red por si acaso. Sin acción, el texto va igual. */
export function accionDelNegocio(a?: AccionTarjeta): ApiAccionNegocio | undefined {
  if (!a) return undefined;
  switch (a.tipo) {
    case "elegir_hueco":
    case "elegir_cliente":
    case "confirmar":
    case "cancelar_cita":
    case "mover_cita":
      return { tipo: a.tipo, ref: a.ref };
    default:
      return undefined;
  }
}

/** La acción tal como la acepta el chat de la app, o undefined si es de
    las que solo tiene el negocio (elegir_cliente, mover_cita). */
export function accionDeLaApp(a?: AccionTarjeta): ApiAccionAsistente | undefined {
  if (!a) return undefined;
  switch (a.tipo) {
    case "elegir_hueco":
    case "elegir_opcion":
    case "confirmar":
    case "cancelar_cita":
      return { tipo: a.tipo, ref: a.ref };
    case "aceptar_extra":
      return { tipo: "aceptar_extra", servicioId: a.servicioId };
    case "rechazar_extra":
      return { tipo: "rechazar_extra" };
    default:
      return undefined;
  }
}

/** El texto de elegir un cliente en la tarjeta «clientes»: su nombre y,
    si lo hay, su contacto, que ya llega enmascarado («…678»). Con el
    contacto se distingue a dos clientes con el mismo nombre. */
export const textoDeCliente = (c: { nombre: string; contacto: string | null }): string =>
  c.contacto ? `${c.nombre} (${c.contacto})` : c.nombre;

/** El texto de «Cancelar» o «Mover» en una cita del negocio. Nombra al
    cliente, el servicio, el día y la hora: el dueño ve varias citas del
    mismo servicio el mismo día. Sin cliente, se dice sin él. */
export function textoDeCita(
  que: "cancelar" | "mover",
  c: { servicio: string; fecha: string; hora: string; cliente?: { nombre: string } | null },
  t: Traducir
): string {
  const clave = que === "cancelar" ? "textoCancelarCita" : "textoMoverCita";
  return t(`asistenteNegocio.${clave}${c.cliente ? "" : "SinCliente"}`, {
    c: c.cliente?.nombre ?? "",
    s: c.servicio,
    f: c.fecha,
    h: c.hora,
  });
}

/** ¿Se ofrecen «Cancelar» y «Mover» en esta cita de la agenda? No si el
    backend dice que ya no se puede cambiar (`modificable: false`): ya
    empezó o pasó, o no está pendiente ni confirmada (atendida, no vino,
    cancelada). El servidor la rechazaría igual, después de gastar un
    turno del modelo y un mensaje del tope del día. Sin el dato (un
    backend de antes), se ofrecen, como hasta ahora. */
export const sePuedeCambiar = (c: { modificable?: boolean }): boolean => c.modificable !== false;

/** «3 visitas», «1 visita» o «Sin visitas», con el número en el formato
    del idioma. null si no se sabe. */
export function textoDeVisitas(n: number | null, t: Traducir, formato: (n: number) => string): string | null {
  if (n === null || !Number.isInteger(n) || n < 0) return null;
  if (n === 0) return t("asistenteNegocio.visitasNinguna");
  return t(n === 1 ? "asistenteNegocio.visitasUno" : "asistenteNegocio.visitas", { n: formato(n) });
}
