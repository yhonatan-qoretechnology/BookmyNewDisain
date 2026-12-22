/* ============================================================
   Diccionario del Asistente Bookmy del negocio — español
   ------------------------------------------------------------
   Los textos del chat del panel para el dueño (COMPANY_ADMIN) y
   el administrador de sede (BRANCH_ADMIN), con Pro o Platino.
   Se cuelgan del diccionario del panel bajo la clave
   `asistenteNegocio` (es.ts), así que se usan con
   t("asistenteNegocio.enLinea").

   Viven aparte de es.ts para poder cambiarlos sin tocar el
   bloque `asistente`, que es el del control del superadmin. El
   chat y sus tarjetas también usan textos de ese bloque que son
   iguales en los dos chats (escribir, enviar, los avisos de
   fallo, Confirmar…). Aquí van los propios del negocio y los que
   cambian en él.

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
  /* Con qué negocio trabaja: el dueño, con todas sus sedes; el admin de
     sede, con la suya (se enseña detrás del negocio). */
  sede: "Sede: {sede}",
  nueva: "Nueva conversación",
  /* «Nueva conversación» mientras un turno sigue en marcha (409): el
     servidor no la cierra hasta que acabe, para que se vea lo que hizo. */
  nuevaOcupada: "Todavía estoy con tu mensaje anterior. Cuando acabe, podrás empezar una conversación nueva.",

  /* El chat */
  /* El nombre corto de la lista de mensajes: lo dice el lector de
     pantalla al llegar a ella (sin nombre, la leería entera). */
  conversacion: "Conversación",
  cargandoConversacion: "Cargando la conversación…",
  falloConversacion: "No se pudo cargar tu conversación. Si escribes, empezará una nueva.",
  /* El nombre del grupo de sugerencias, para el lector de pantalla */
  ejemplos: "Puedes pedirle, por ejemplo:",

  /* Tarjetas: para quién es la cita */
  para: "Para",
  citaDe: "Cita de",
  /* La tarjeta de clientes encontrados */
  deFuera: "Aún no ha reservado contigo",
  visitas: "{n} visitas",
  visitasUno: "{n} visita",
  visitasNinguna: "Sin visitas",
  /* La agenda: cada cita se puede cancelar o mover. Lo que se manda al
     tocarlo se ve en el chat como si lo hubieras escrito: {c} es el
     cliente, {s} el servicio, {f} el día y {h} la hora. */
  mover: "Mover",
  textoCancelarCita: "Quiero cancelar la cita de {c}: {s}, {f} a las {h}",
  textoCancelarCitaSinCliente: "Quiero cancelar la cita de {s} del {f} a las {h}",
  textoMoverCita: "Quiero mover la cita de {c}: {s}, {f} a las {h}",
  textoMoverCitaSinCliente: "Quiero mover la cita de {s} del {f} a las {h}",
  /* Mover una cita: la propuesta y la cita ya movida */
  cambioPregunta: "¿Mover esta cita?",
  antes: "Antes",
  despues: "Después",
  citaMovida: "Cita movida",
  /* Dar de alta a un cliente: la propuesta y el cliente ya creado */
  altaTitulo: "¿Dar de alta a este cliente?",
  clienteCreado: "Cliente dado de alta",
  /* Abre el detalle de la reserva del panel */
  verReserva: "Ver la reserva",
  verReservaHora: "Ver la reserva de las {h}",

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
  /* Vuelve a pedir el estado desde el aviso de por qué no está disponible */
  comprobar: "Volver a comprobar",
  /* Debajo del aviso, si volver a comprobar falló */
  falloComprobar: "No se pudo comprobar ahora. Puede ser la conexión o el servidor: vuelve a intentarlo en un momento.",

  /* Si no se pudo cargar el estado */
  falloTitulo: "No se pudo cargar el asistente",
  falloTexto: "Puede ser la conexión o el servidor. Vuelve a intentarlo en un momento.",
  reintentar: "Reintentar",

  /* De la vista provisional de antes del chat. Ya no se usan. */
  agendaNegocio: "Trabaja con la agenda de {negocio}",
  sedes: "Sedes: {sedes}",
  proximamente: "Muy pronto podrás escribirle aquí para reservar, cancelar y mover citas.",
};

export default asistenteNegocioEs;
export type AsistenteNegocioDictionary = typeof asistenteNegocioEs;
