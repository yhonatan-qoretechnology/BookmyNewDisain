/* ============================================================
   Diccionario del Asistente Bookmy del negocio — inglés
   ------------------------------------------------------------
   Mismas claves que asistente-negocio.es.ts, una por una: está
   tipado contra AsistenteNegocioDictionary, así que si falta o
   sobra una clave, `npx tsc --noEmit` lo marca. Se cuelga de
   en.ts bajo la clave `asistenteNegocio`.

   Ojo al traducir: las {variables} tienen que sobrevivir.
============================================================ */
import type { AsistenteNegocioDictionary } from "./asistente-negocio.es";

const asistenteNegocioEn: AsistenteNegocioDictionary = {
  enLinea: "Online",
  restantes: "You have {n} messages left today",
  restantesUno: "You have {n} message left today",
  restantesNinguno: "You have no messages left today",
  sede: "Branch: {sede}",
  nueva: "New conversation",
  nuevaOcupada: "I'm still working on your previous message. When it's done, you can start a new conversation.",

  conversacion: "Conversation",
  cargandoConversacion: "Loading the conversation…",
  falloConversacion: "Couldn't load your conversation. If you write, a new one will start.",
  ejemplos: "You can ask it, for example:",

  para: "For",
  citaDe: "Appointment for",
  deFuera: "Hasn't booked with you yet",
  visitas: "{n} visits",
  visitasUno: "{n} visit",
  visitasNinguna: "No visits yet",
  mover: "Move",
  textoCancelarCita: "I want to cancel {c}'s appointment: {s}, {f} at {h}",
  textoCancelarCitaSinCliente: "I want to cancel the {s} appointment on {f} at {h}",
  textoMoverCita: "I want to move {c}'s appointment: {s}, {f} at {h}",
  textoMoverCitaSinCliente: "I want to move the {s} appointment on {f} at {h}",
  cambioPregunta: "Move this appointment?",
  antes: "Before",
  despues: "After",
  citaMovida: "Appointment moved",
  altaTitulo: "Add this client?",
  clienteCreado: "Client added",
  verReserva: "View booking",
  verReservaHora: "View the {h} booking",

  motivos: {
    apagado: {
      titulo: "The assistant is paused",
      texto: "Bookmy has paused it for every business. Try again later.",
    },
    sin_proveedor: {
      titulo: "The assistant isn't available",
      texto: "It can't reply right now. Try again later.",
    },
    negocio_apagado: {
      titulo: "The assistant is turned off for your business",
      texto: "If you want to use it again, talk to the Bookmy team.",
    },
    sin_plan: {
      titulo: "The assistant comes with Bookmy CRM Pro",
      texto: "With Pro or Platinum, it books, cancels and moves appointments for you.",
    },
    sin_alcance: {
      titulo: "Your account has no active business",
      texto:
        "The assistant works with the schedule of your business or your branch, and your account has none active. If you think this is a mistake, talk to the Bookmy team.",
    },
  },
  comprobar: "Check again",
  falloComprobar: "Couldn't check right now. It may be the connection or the server: try again in a moment.",

  falloTitulo: "Couldn't load the assistant",
  falloTexto: "It may be the connection or the server. Try again in a moment.",
  reintentar: "Try again",

  agendaNegocio: "Works with the schedule of {negocio}",
  sedes: "Branches: {sedes}",
  proximamente: "Soon you'll be able to write to it here to book, cancel and move appointments.",
};

export default asistenteNegocioEn;
