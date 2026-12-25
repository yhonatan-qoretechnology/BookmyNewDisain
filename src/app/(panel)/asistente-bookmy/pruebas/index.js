/* ============================================================
   Pruebas del control del Asistente Bookmy (sin navegador)
   ------------------------------------------------------------
   La lógica pura de la página del superadmin: el formulario, la
   tabla de conversaciones, «Uso por negocio» y las cifras de uso.
   Todas, desde la carpeta del panel:
     node --test "src/app/(panel)/asistente-bookmy/pruebas/"
   Una sola:
     node --test "src/app/(panel)/asistente-bookmy/pruebas/uso.test.mjs"
   Sin dependencias: node:test y Node 24, que entiende los .ts.

   Con una carpeta, node --test no busca pruebas dentro: la ejecuta
   como un módulo, y Node entra por su index.js. Por eso está este
   fichero, que carga cada *.test.mjs de aquí. Va en CommonJS: así
   Node lo lee a la primera, sin avisos.
============================================================ */
const { readdirSync } = require("node:fs");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");

for (const nombre of readdirSync(__dirname).filter((n) => n.endsWith(".test.mjs")).sort()) {
  import(pathToFileURL(join(__dirname, nombre)).href).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
