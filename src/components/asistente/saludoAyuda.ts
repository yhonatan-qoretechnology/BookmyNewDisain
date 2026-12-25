/* ============================================================
   Asistente Bookmy — el saludo de la ayuda del panel
   ------------------------------------------------------------
   Lógica aparte del botón de ayuda (components/layout/Chatbot.tsx)
   para poder probarla sola (pruebas/saludoAyuda.test.mjs).

   El saludo («¡Hola! Soy tu asistente BookMy…») sale una vez por
   navegador, encima del botón de ayuda, abajo a la derecha. En la
   página del Asistente Bookmy ahí están el campo de texto del chat
   y su botón de enviar: el globo los tapaba unos segundos en cada
   carga, y a 390 px tocar el campo abría la ayuda. Ahí no sale.
============================================================ */
import { ROUTES } from "@/constants";

/** Cuánto se queda el saludo si nadie lo toca. */
export const SALUDO_MS = 9000;

/** Las páginas con un chat propio abajo a la derecha. */
const CON_CHAT_PROPIO: readonly string[] = [ROUTES.asistente];

/** ¿Puede salir el saludo en esta ruta? No en una página con chat
    propio, ni en lo que cuelga de ella. */
export const saludoPermitido = (ruta: string | null): boolean =>
  !CON_CHAT_PROPIO.some((r) => ruta === r || !!ruta?.startsWith(`${r}/`));

/** Retira el saludo pasado `ms` si nadie lo ha tocado y lo da por visto:
    si no, volvía a salir en cada carga hasta que alguien lo cerraba a
    mano. Devuelve cómo cancelarlo (al desmontar). */
export function retirarSaludo(cerrar: () => void, marcarVisto: () => void, ms: number = SALUDO_MS): () => void {
  const reloj = setTimeout(() => {
    cerrar();
    marcarVisto();
  }, ms);
  return () => clearTimeout(reloj);
}
