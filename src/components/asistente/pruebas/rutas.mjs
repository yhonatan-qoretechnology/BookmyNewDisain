/* ============================================================
   Pruebas del chat de prueba: cómo carga Node los módulos del panel
   ------------------------------------------------------------
   No es una prueba: lo importa cada una, lo primero.

   Node 24 entiende los .ts quitándoles los tipos, sin instalar
   nada. Pero el panel importa como Next: «@/api/http» (el alias de
   tsconfig) y «./errores» (sin extensión). Este gancho los resuelve
   igual: «@/x» es src/x, y una ruta sin extensión prueba .ts, .tsx
   y /index.ts. Además dice que los .ts de src son módulos ES: si
   no, Node los lee antes como CommonJS y avisa al ver import.

   Las pruebas cargan los módulos del panel con import(), después de
   importar este fichero: un import fijo se resolvería antes de que
   el gancho exista.
============================================================ */
import { registerHooks } from "node:module";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/* src/, tres carpetas por encima de esta */
const SRC = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const enSrc = (fichero) => fichero.startsWith(SRC + path.sep);

const buscar = (base) => {
  for (const extension of ["", ".ts", ".tsx", "/index.ts"]) {
    const fichero = base + extension;
    if (existsSync(fichero) && statSync(fichero).isFile()) return fichero;
  }
  return null;
};

registerHooks({
  resolve(especificador, contexto, siguiente) {
    const padre = contexto.parentURL?.startsWith("file:") ? fileURLToPath(contexto.parentURL) : null;
    let base = null;
    if (especificador.startsWith("@/")) base = path.join(SRC, especificador.slice(2));
    else if (padre && enSrc(padre) && /^\.\.?\//.test(especificador)) base = path.resolve(path.dirname(padre), especificador);
    const fichero = base && buscar(base);
    const r = fichero ? { url: pathToFileURL(fichero).href, shortCircuit: true } : siguiente(especificador, contexto);
    if (r.url.startsWith("file:") && r.url.endsWith(".ts") && enSrc(fileURLToPath(r.url))) return { ...r, format: "module-typescript" };
    return r;
  },
});
