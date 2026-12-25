/* ============================================================
   Asistente Bookmy — los contactos enmascarados no se parten
   ------------------------------------------------------------
   Lógica pura (sin React), aparte de TextoConContactos para poder
   probarla sola (pruebas/contactos.test.mjs).

   El backend enseña el teléfono y el correo de un cliente
   enmascarados: «…201» y «i***@example.com». En un hueco estrecho
   (a 390 px) el navegador cortaba la línea entre «…» y «201»: las
   reglas de corte de Unicode dejan cortar después de «…». Un correo
   se puede cortar tras un guion de su dominio. Aquí se separan esos
   trozos del resto, para pintarlos enteros. El texto no cambia: los
   trozos, unidos, son el texto tal cual.
============================================================ */

/** Un teléfono enmascarado («…201») o un correo enmascarado
    («i***@example.com», o «…@gmail.com»). El dominio acaba en letra o
    cifra: el punto o el paréntesis de detrás («…@x.es).») no entran. */
const CONTACTO_ENMASCARADO = /…\d+|(?:…|[^\s*]\*{3})@[\p{L}\p{N}.-]*[\p{L}\p{N}]/gu;

export type TrozoDeTexto = { texto: string; contacto: boolean };

/** El texto en trozos, en orden, con cada contacto enmascarado aparte
    (`contacto: true`). Sin contactos, un solo trozo; vacío, ninguno. */
export function trozosConContactos(texto: string): TrozoDeTexto[] {
  const trozos: TrozoDeTexto[] = [];
  let desde = 0;
  for (const m of texto.matchAll(CONTACTO_ENMASCARADO)) {
    const inicio = m.index ?? 0;
    if (inicio > desde) trozos.push({ texto: texto.slice(desde, inicio), contacto: false });
    trozos.push({ texto: m[0], contacto: true });
    desde = inicio + m[0].length;
  }
  if (desde < texto.length) trozos.push({ texto: texto.slice(desde), contacto: false });
  return trozos;
}
