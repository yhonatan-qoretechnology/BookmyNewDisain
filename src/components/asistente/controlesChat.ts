/* ============================================================
   Asistente Bookmy — lo que deja hacer el chat
   ------------------------------------------------------------
   Lógica pura (sin React), aparte de ChatAsistente para poder
   probarla sola (pruebas/controlesChat.test.mjs):
   · Cuándo se puede enviar, cuándo valen los botones de las
     tarjetas y cuándo se puede empezar una conversación nueva.
   · Cuándo vuelve el foco al campo de texto.
   · Cuánto crece el campo de texto.
============================================================ */

/** En qué anda el chat:
    · cargando: aún no ha llegado la conversación guardada.
    · enviando: un envío en marcha.
    · reiniciando: se está pidiendo una conversación nueva.
    · esperando: se espera la respuesta de un turno, también si no se
      pudo comprobar si llegó (Espera.sinComprobar).
    · enDuda: un envío que falló aquí sin saber si llegó al servidor. */
export interface EstadoDelChat {
  cargando: boolean;
  enviando: boolean;
  reiniciando: boolean;
  esperando: boolean;
  enDuda: boolean;
}

/** Lo que se puede hacer ahora:
    · enviar: mandar lo escrito en el campo o tocar una sugerencia. No
      mientras se carga, se envía o se empieza una conversación nueva:
      el mensaje saldría con la conversación que se está cerrando. Ni con
      un envío en duda: otro a ciegas podría ser el mismo turno pagado
      dos veces. Sí mientras se espera una respuesta: si el turno sigue,
      el servidor responde 409 y el chat relee lo guardado.
    · tarjetas: los botones de las tarjetas (Confirmar, un hueco, Mover…).
      Tampoco mientras se espera una respuesta: la tarjeta de antes iría
      contra algo que quizá ya cambió. Y mientras se empieza una
      conversación nueva, Confirmar iría contra una propuesta que se está
      cerrando.
    · nueva: «Nueva conversación». Tampoco mientras se espera una
      respuesta o hay un envío en duda: ese turno acabaría igual (una
      reserva, una cancelación…) en la conversación cerrada, y su
      resultado no se vería nunca. */
export function queSePuede(e: EstadoDelChat): { enviar: boolean; tarjetas: boolean; nueva: boolean } {
  const enviar = !(e.cargando || e.enviando || e.reiniciando || e.enDuda);
  const sinTurnoPendiente = enviar && !e.esperando;
  return { enviar, tarjetas: sinTurnoPendiente, nueva: sinTurnoPendiente };
}

/** ¿Se perdió el foco? Nadie lo tiene (o lo tiene el <body>), o lo tiene
    un botón del chat que se apagó mientras iba (`propios`: el de enviar,
    «Nueva conversación»). Entonces vuelve al campo de texto. Si está en
    otro sitio (se abrió una reserva, se escribe en otra cosa), se deja. */
export const focoPerdido = (activo: unknown, body: unknown, ...propios: unknown[]): boolean =>
  !activo || activo === body || propios.includes(activo);

/** Lo que se mide del campo de texto con su alto de siempre (una línea):
    · contenido: scrollHeight, lo que ocupa lo escrito con el relleno.
    · visible: clientHeight, lo que se ve de eso.
    · bordes: el de arriba más el de abajo (el alto lleva los bordes:
      border-box).
    · maximo: su max-height, en px (Infinity si no tiene). */
export interface MedidasDelCampo {
  contenido: number;
  visible: number;
  bordes: number;
  maximo: number;
}

/** El alto del campo para que se vea todo lo escrito, sin pasar del
    máximo. null si cabe en una línea: se deja el alto del CSS. `barra`:
    pasa del máximo, así que se queda en el máximo y lo demás se ve
    desplazándolo. Sin ella, el campo mide justo lo escrito y no hace
    falta barra. */
export function altoDelCampo(m: MedidasDelCampo): { alto: number | null; barra: boolean } {
  if (m.contenido <= m.visible) return { alto: null, barra: false };
  const alto = m.contenido + m.bordes;
  return alto > m.maximo ? { alto: m.maximo, barra: true } : { alto, barra: false };
}
