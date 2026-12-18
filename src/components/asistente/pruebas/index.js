/* ============================================================
   Pruebas del chat de prueba del Asistente Bookmy (sin navegador)
   ------------------------------------------------------------
   Todas, desde la carpeta del panel:
     node --test src/components/asistente/pruebas/
   Una sola:
     node --test src/components/asistente/pruebas/listaChat.test.mjs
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
