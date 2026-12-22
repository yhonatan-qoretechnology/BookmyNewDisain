/* ============================================================
   Pruebas de saludoAyuda.ts: el saludo del botón de ayuda del
   panel no sale en la página del Asistente Bookmy (tapaba el campo
   de texto y el botón de enviar del chat), y al retirarse solo
   cuenta como visto.
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/saludoAyuda.test.mjs
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const S = await import("../saludoAyuda.ts");

describe("saludoPermitido: dónde puede salir el saludo de la ayuda", () => {
  test("en la página del Asistente Bookmy, no: su globo taparía el campo y el botón de enviar del chat", () => {
    assert.equal(S.saludoPermitido("/asistente-bookmy"), false);
    assert.equal(S.saludoPermitido("/asistente-bookmy/otra"), false);
  });

  test("en las demás, sí", () => {
    for (const ruta of ["/dashboard", "/reservas", "/asistente-bookmyx", "/", null]) assert.equal(S.saludoPermitido(ruta), true, String(ruta));
  });
});

describe("retirarSaludo: el saludo se va solo y cuenta como visto", () => {
  test("pasados 9 s se cierra y se da por visto: no vuelve a salir en cada carga", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const hecho = [];
    S.retirarSaludo(
      () => hecho.push("cerrar"),
      () => hecho.push("visto")
    );
    t.mock.timers.tick(8999);
    assert.deepEqual(hecho, []);
    t.mock.timers.tick(1);
    assert.deepEqual(hecho, ["cerrar", "visto"]);
    assert.equal(S.SALUDO_MS, 9000);
  });

  test("si se cancela antes (la página se desmonta), ni se cierra ni se da por visto", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const hecho = [];
    const cancelar = S.retirarSaludo(
      () => hecho.push("cerrar"),
      () => hecho.push("visto"),
      500
    );
    cancelar();
    t.mock.timers.tick(10_000);
    assert.deepEqual(hecho, []);
  });
});
