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

  agendaNegocio: "Works with the schedule of {negocio}",
  sedes: "Branches: {sedes}",
  sede: "Branch: {sede}",
  ejemplos: "You can ask it, for example:",
  proximamente: "Soon you'll be able to write to it here to book, cancel and move appointments.",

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

  falloTitulo: "Couldn't load the assistant",
  falloTexto: "It may be the connection or the server. Try again in a moment.",
  reintentar: "Try again",
};

export default asistenteNegocioEn;
