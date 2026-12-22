/* ============================================================
   Diccionario del Asistente Bookmy del negocio — español
   ------------------------------------------------------------
   Los textos del chat del panel para el dueño (COMPANY_ADMIN) y
   el administrador de sede (BRANCH_ADMIN), con Pro o Platino.
   Se cuelgan del diccionario del panel bajo la clave
   `asistenteNegocio` (es.ts), así que se usan con
   t("asistenteNegocio.enLinea").

   Viven aparte de es.ts para poder cambiarlos sin tocar el
   bloque `asistente`, que es el del control del superadmin.

   El saludo y las sugerencias NO están aquí: los manda el backend
   en el idioma de la cuenta (GET asistente-bookmy/negocio/estado).

   El inglés vive en asistente-negocio.en.ts con exactamente las
   mismas claves: su tipo sale de este objeto, así que si falta o
   sobra una clave, `npx tsc --noEmit` lo marca.
============================================================ */

const asistenteNegocioEs = {
  /* Cabecera del chat */
  enLinea: "En línea",
  /* Las claves «…Uno» son la forma de 1 (t() no hace plurales) */
  restantes: "Te quedan {n} mensajes hoy",
  restantesUno: "Te queda {n} mensaje hoy",
  restantesNinguno: "No te quedan mensajes hoy",

  /* Con qué agenda trabaja: la del negocio entero (dueño) o la de una
     sede (admin de sede) */
  agendaNegocio: "Trabaja con la agenda de {negocio}",
  sedes: "Sedes: {sedes}",
  sede: "Sede: {sede}",
  ejemplos: "Puedes pedirle, por ejemplo:",
  proximamente: "Muy pronto podrás escribirle aquí para reservar, cancelar y mover citas.",

  /* Por qué no está disponible: el `motivo` de GET negocio/estado.
     Con «sin_plan» la página enseña el candado de Pro, como los demás
     módulos de pago; su texto queda por si hace falta en otro sitio. */
  motivos: {
    apagado: {
      titulo: "El asistente está en pausa",
      texto: "Bookmy lo ha pausado para todos los negocios. Vuelve a probar más tarde.",
    },
    sin_proveedor: {
      titulo: "El asistente no está disponible",
      texto: "Ahora mismo no puede contestar. Vuelve a probar más tarde.",
    },
    negocio_apagado: {
      titulo: "El asistente está apagado en tu negocio",
      texto: "Si quieres volver a usarlo, habla con el equipo de Bookmy.",
    },
    sin_plan: {
      titulo: "El asistente entra en Bookmy CRM Pro",
      texto: "Con Pro o Platino, reserva, cancela y mueve citas por ti.",
    },
    sin_alcance: {
      titulo: "Tu cuenta no tiene un negocio activo",
      texto:
        "El asistente trabaja con la agenda de tu negocio o de tu sede, y tu cuenta no tiene ninguno activo. Si crees que es un error, habla con el equipo de Bookmy.",
    },
  },

  /* Si no se pudo cargar el estado */
  falloTitulo: "No se pudo cargar el asistente",
  falloTexto: "Puede ser la conexión o el servidor. Vuelve a intentarlo en un momento.",
  reintentar: "Reintentar",
};

export default asistenteNegocioEs;
export type AsistenteNegocioDictionary = typeof asistenteNegocioEs;
