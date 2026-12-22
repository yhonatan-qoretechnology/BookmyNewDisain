/* ============================================================
   Pruebas de las claves de texto de los chats del asistente
   ------------------------------------------------------------
   Busca en el código de los chats y de la página del negocio cada
   clave escrita tal cual («asistente.…» y «asistenteNegocio.…»),
   más las que se arman al vuelo, y comprueba que cada una es un
   texto en es y en. Si faltara, el panel enseñaría la clave
   («asistente.x») en vez del texto.
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/claves.test.mjs
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { default: es } = await import("@/i18n/dictionaries/es");
const { default: en } = await import("@/i18n/dictionaries/en");

/* src/, tres carpetas por encima de esta */
const SRC = fileURLToPath(new URL("../../../", import.meta.url));
const leer = (fichero) => readFileSync(SRC + fichero, "utf8");
const FICHEROS = [
  "components/asistente/ChatAsistente.tsx",
  "components/asistente/TarjetaAsistente.tsx",
  "components/asistente/MensajesAsistente.tsx",
  "components/asistente/avisosChat.ts",
  "components/asistente/errores.ts",
  "components/asistente/acciones.ts",
  "components/asistente/negocio.ts",
  "app/(panel)/asistente-bookmy/AsistenteNegocio.tsx",
];

/* Las pantallas de la app que nombra la tarjeta «accion», tal como las
   lista TarjetaAsistente (PANTALLAS) */
const listaPantallas = leer("components/asistente/TarjetaAsistente.tsx").match(/const PANTALLAS = \[([^\]]*)\]/)?.[1] ?? "";
const PANTALLAS = [...listaPantallas.matchAll(/"(\w+)"/g)].map((m) => m[1]);

/* Las que se arman al vuelo: no salen buscando en el código */
const AL_VUELO = [
  ...["apagado", "sin_proveedor", "negocio_apagado", "sin_alcance"].flatMap((m) => [
    `asistenteNegocio.motivos.${m}.titulo`,
    `asistenteNegocio.motivos.${m}.texto`,
  ]),
  ...["asistente", "asistenteNegocio"].flatMap((e) => [`${e}.restantes`, `${e}.restantesUno`, `${e}.restantesNinguno`]),
  ...["textoCancelarCita", "textoMoverCita"].flatMap((c) => [`asistenteNegocio.${c}`, `asistenteNegocio.${c}SinCliente`]),
  ...PANTALLAS.map((p) => `asistente.pantallas.${p}`),
];

const ESCRITAS = new Set(
  FICHEROS.flatMap((f) => [...leer(f).matchAll(/["'`](asistente(?:Negocio)?\.[A-Za-z_][\w.]*)["'`]/g)].map((m) => m[1]))
);

const valor = (dic, clave) => clave.split(".").reduce((o, k) => o?.[k], dic);
/* Todas las claves de un bloque, con su ruta («motivos.apagado.titulo») */
const claves = (o, ruta = "") =>
  Object.entries(o)
    .flatMap(([k, v]) => (v && typeof v === "object" ? claves(v, `${ruta}${k}.`) : [`${ruta}${k}`]))
    .sort();
const variables = (texto) => [...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("claves de texto de los chats y de la página del negocio", () => {
  test("la búsqueda las encuentra (si no, la prueba no probaría nada)", () => {
    assert.ok(ESCRITAS.size > 40, String(ESCRITAS.size));
    for (const clave of ["asistenteNegocio.nueva", "asistente.placeholder", "asistenteNegocio.comprobar"]) assert.ok(ESCRITAS.has(clave), clave);
    assert.ok(PANTALLAS.length >= 6, PANTALLAS.join());
  });

  for (const [idioma, dic] of [
    ["es", es],
    ["en", en],
  ]) {
    test(`cada una es un texto en ${idioma}`, () => {
      const faltan = [...ESCRITAS, ...AL_VUELO].filter((c) => typeof valor(dic, c) !== "string");
      assert.deepEqual(faltan, []);
    });
  }

  test("el bloque del negocio tiene las mismas claves en es y en, con las mismas variables ({n}, {c}…)", () => {
    assert.deepEqual(claves(en.asistenteNegocio), claves(es.asistenteNegocio));
    for (const c of claves(es.asistenteNegocio)) {
      assert.deepEqual(variables(valor(en.asistenteNegocio, c)), variables(valor(es.asistenteNegocio, c)), c);
    }
  });
});
