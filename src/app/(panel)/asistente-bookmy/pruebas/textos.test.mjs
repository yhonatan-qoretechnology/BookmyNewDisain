/* ============================================================
   Pruebas de los textos del control: cada clave «asistente.…» que
   nombran sus ficheros existe en es y en (t() con una clave que no
   existe enseña la ruta de la clave en pantalla). Las que se cuentan
   con cuenta(n, clave) tienen también su forma de 1 («…Uno»).
   Las claves que se arman por partes (los avisos sin filas y lo que
   hizo el asistente en el panel) las prueban conversaciones.test.mjs
   y negocios.test.mjs con sus textos.
     node --test "src/app/(panel)/asistente-bookmy/pruebas/"
     node --test "src/app/(panel)/asistente-bookmy/pruebas/textos.test.mjs"
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { default: es } = await import("@/i18n/dictionaries/es");
const { default: en } = await import("@/i18n/dictionaries/en");

/* La carpeta de la página (asistente-bookmy) */
const CARPETA = fileURLToPath(new URL("..", import.meta.url));
const FICHEROS = [
  "ControlAsistente.tsx",
  "Esqueleto.tsx",
  "formulario.ts",
  "conversaciones.ts",
  ...readdirSync(path.join(CARPETA, "control"))
    .filter((n) => /\.tsx?$/.test(n))
    .map((n) => `control/${n}`),
];
const leer = (fichero) => readFileSync(path.join(CARPETA, fichero), "utf8");
const valor = (dic, clave) => clave.split(".").reduce((o, k) => o?.[k], dic);

const claves = new Set();
const contadas = new Set();
for (const fichero of FICHEROS) {
  const texto = leer(fichero);
  for (const m of texto.matchAll(/"(asistente\.[A-Za-z]+)"/g)) claves.add(m[1]);
  for (const m of texto.matchAll(/cuenta\([^,()]+(?:\([^)]*\))?[^,()]*,\s*"(asistente\.[A-Za-z]+)"\)/g)) contadas.add(m[1]);
}

describe("Los textos del control existen en los dos idiomas", () => {
  test("se encuentran claves en los ficheros (si no, la prueba no prueba nada)", () => {
    assert.ok(claves.size > 100, `solo ${claves.size} claves`);
    assert.ok(contadas.size >= 8, `solo ${contadas.size} claves contadas`);
  });

  for (const [idioma, dic] of [
    ["es", es],
    ["en", en],
  ]) {
    test(`cada clave tiene texto en ${idioma}`, () => {
      const faltan = [...claves].filter((c) => typeof valor(dic, c) !== "string");
      assert.deepEqual(faltan, []);
    });

    test(`cada clave contada tiene su forma de 1 en ${idioma}`, () => {
      const faltan = [...contadas].filter((c) => typeof valor(dic, `${c}Uno`) !== "string");
      assert.deepEqual(faltan, []);
    });
  }
});

describe("La página del superadmin es solo control", () => {
  test("sin chat de prueba", () => {
    assert.doesNotMatch(leer("ControlAsistente.tsx"), /from\s+"@\/components\/asistente\/ChatPrueba"/);
  });
});
