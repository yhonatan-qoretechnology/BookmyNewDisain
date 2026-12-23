/* ============================================================
   Pruebas del marcado de los chats: lo que no se puede probar
   con lógica pura (sin navegador, sin React). Como claves.test.mjs,
   lee el código de los componentes y mira que:
   · «Escribiendo…» se anuncia en una región que está siempre y solo
     cambia de texto; los puntos de la lista son solo para la vista.
   · «Ver la reserva» no se anuncia como un diálogo: el detalle que
     abre (ReservaPopup) no lo es.
   · El chat y las tarjetas usan las reglas probadas aparte
     (controlesChat.ts, acciones.ts, saludoAyuda.ts).
   · Los contactos enmascarados de las burbujas y las tarjetas van
     enteros (TextoConContactos, con contactos.ts).
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/marcado.test.mjs
============================================================ */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/* src/, tres carpetas por encima de esta */
const SRC = fileURLToPath(new URL("../../../", import.meta.url));
/* El código sin comentarios: lo que dice un comentario no cuenta */
const leer = (fichero) =>
  readFileSync(SRC + fichero, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const chat = leer("components/asistente/ChatAsistente.tsx");
const tarjeta = leer("components/asistente/TarjetaAsistente.tsx");
const mensajes = leer("components/asistente/MensajesAsistente.tsx");
const ayuda = leer("components/layout/Chatbot.tsx");

/* La etiqueta de apertura de JSX que lleva `marca`, con sus atributos.
   Desde el «<» de antes hasta el «>» que la cierra, saltando lo que va
   entre llaves (un «=>» dentro de onClick no la cierra). */
function etiquetaCon(fuente, marca) {
  const m = new RegExp(marca).exec(fuente);
  if (!m) return "";
  const inicio = fuente.lastIndexOf("<", m.index);
  let llaves = 0;
  for (let i = inicio; i < fuente.length; i++) {
    const c = fuente[i];
    if (c === "{") llaves++;
    else if (c === "}") llaves--;
    else if (c === ">" && llaves === 0) return fuente.slice(inicio, i + 1);
  }
  return "";
}

describe("«Escribiendo…» se anuncia con un lector de pantalla", () => {
  test("una región role=\"status\" que está siempre y cambia de texto, no una que aparece ya hecha", () => {
    assert.match(chat, /role="status"\s*>\s*\{escribiendo \? t\("asistente\.escribiendo"\) : ""\}/);
  });

  test("los puntos de la lista son solo para la vista: sin role ni aria-label, y su fila con aria-hidden", () => {
    const puntos = etiquetaCon(chat, "styles\\.escribiendo");
    assert.ok(puntos, "no se encuentran los puntos de «escribiendo»");
    assert.doesNotMatch(puntos, /role=|aria-label=/);
    assert.match(chat, /\{escribiendo && \(\s*<div[^<>]*aria-hidden/);
  });
});

describe("«Ver la reserva» no anuncia un diálogo que no llega", () => {
  test("sin aria-haspopup: el detalle de la reserva no es un diálogo accesible", () => {
    assert.doesNotMatch(tarjeta, /aria-haspopup/);
  });
});

describe("el chat y las tarjetas usan las reglas probadas aparte", () => {
  test("«Nueva conversación», el botón de enviar, las sugerencias y las tarjetas, con queSePuede", () => {
    assert.match(etiquetaCon(chat, "ref=\\{botonNueva\\}"), /disabled=\{!puede\.nueva\}/);
    assert.match(etiquetaCon(chat, "ref=\\{botonEnviar\\}"), /disabled=\{!puede\.enviar \|\| !texto\.trim\(\)\}/);
    assert.match(etiquetaCon(chat, "styles\\.sugerencia\\b"), /disabled=\{!puede\.enviar\}/);
    assert.match(chat, /onAccion=\{puede\.tarjetas \?/);
  });

  test("enviar y «Nueva conversación» miran lo que hay en marcha al instante (refs), no el estado de hace un render", () => {
    assert.match(chat, /if \(!limpio \|\| !queSePuede\(enMarcha\(\)\)\.enviar\) return;/);
    assert.match(chat, /if \(!queSePuede\(enMarcha\(\)\)\.nueva\) return;/);
    assert.match(chat, /reiniciando: reiniciandoAhora\.current/);
  });

  test("un 409 al pedir una conversación nueva, con su aviso", () => {
    assert.match(chat, /toast\(avisoDeFalloNueva\(e, t\), "error"\)/);
  });

  test("tras «Nueva conversación», el foco vuelve al campo si se perdió", () => {
    assert.match(chat, /focoPerdido\(document\.activeElement, document\.body, botonNueva\.current\)/);
  });

  test("el campo crece con lo escrito (altoDelCampo): cada vez que cambia el texto, y con otro ancho", () => {
    assert.match(chat, /const ajustarCampo = useCallback\(\(\) => \{[\s\S]*?altoDelCampo\(\{/);
    assert.match(chat, /useLayoutEffect\(ajustarCampo, \[texto, ajustarCampo\]\)/);
    assert.match(chat, /addEventListener\("resize", ajustarCampo\)/);
  });

  test("«Mover» y «Cancelar» solo en las citas que se pueden cambiar (en los dos modos)", () => {
    assert.equal(tarjeta.match(/\{activa && sePuedeCambiar\(c\) && \(/g)?.length, 2);
  });

  test("la ayuda del panel no enseña su saludo en la página del asistente y, al retirarlo, lo da por visto", () => {
    assert.match(ayuda, /state === "TOOLTIP" && conSaludo && \(/);
    assert.match(ayuda, /return retirarSaludo\(/);
  });
});

describe("los contactos enmascarados van enteros («…201», no «…» y «201» en dos líneas)", () => {
  test("el texto de cada burbuja, con TextoConContactos", () => {
    assert.match(mensajes, /<TextoConContactos texto=\{m\.texto\} \/>/);
    assert.doesNotMatch(mensajes, />\s*\{m\.texto\}\s*</);
  });

  test("el contacto del cliente de cada cita y el de la lista de clientes, también", () => {
    assert.match(tarjeta, /<TextoConContactos texto=\{cliente\.contacto\} \/>/);
    assert.match(tarjeta, /<TextoConContactos texto=\{detalle\} \/>/);
  });

  test("cada contacto, un inline-block que no pasa del ancho de su línea: baja entero y no se sale", () => {
    const css = readFileSync(SRC + "components/asistente/asistente.module.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.match(css, /\.contacto \{ display: inline-block; max-width: 100%; \}/);
  });
});
