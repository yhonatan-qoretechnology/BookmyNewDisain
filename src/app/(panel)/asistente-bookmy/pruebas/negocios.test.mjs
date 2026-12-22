/* ============================================================
   Pruebas de control/negocios.ts: «Uso por negocio». Los periodos,
   lo que hizo el asistente en el panel, el plan, la tabla sin filas
   y el interruptor de cada fila (en el acto, vuelta atrás si falla
   y el reloj de escrituras frente a las listas que llegan tarde).
     node --test "src/app/(panel)/asistente-bookmy/pruebas/"
     node --test "src/app/(panel)/asistente-bookmy/pruebas/negocios.test.mjs"
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const N = await import("../control/negocios.ts");
const { default: es } = await import("@/i18n/dictionaries/es");
const { default: en } = await import("@/i18n/dictionaries/en");

/* Como el t() del panel, con los diccionarios de verdad */
const traductor = (dic) => (clave, vars) =>
  clave
    .split(".")
    .reduce((o, k) => o?.[k], dic)
    .replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k]));

/* Singular y plural como en la tabla: la clave «…Uno» es la de 1 */
const cuenta = (t) => (n, clave) => t(n === 1 ? `${clave}Uno` : clave, { n });

describe("PERIODOS: 7, 30 o 90 días (el backend acepta hasta 90)", () => {
  test("solo esos tres", () => {
    assert.deepEqual([...N.PERIODOS], [7, 30, 90]);
    for (const d of [7, 30, 90]) assert.equal(N.esPeriodo(d), true, String(d));
    for (const d of [0, 1, 14, 91, 365, Number.NaN]) assert.equal(N.esPeriodo(d), false, String(d));
  });
});

describe("busquedaDeNegocio: la búsqueda que se manda cabe en la del backend (80)", () => {
  test("hasta 80 caracteres va tal cual", () => {
    assert.equal(N.MAX_BUSQUEDA_NEGOCIO, 80);
    assert.equal(N.busquedaDeNegocio(""), "");
    assert.equal(N.busquedaDeNegocio("Peluquería Ana"), "Peluquería Ana");
    assert.equal(N.busquedaDeNegocio("a".repeat(80)), "a".repeat(80));
  });

  test("más larga, se corta a 80: un texto pegado no deja la tabla en el fallo", () => {
    assert.equal(N.busquedaDeNegocio("b".repeat(81)), "b".repeat(80));
    assert.equal(N.busquedaDeNegocio("c".repeat(500)).length, 80);
  });

  test("se corta por caracteres enteros: un emoji no se parte", () => {
    const r = N.busquedaDeNegocio("💇".repeat(100));
    assert.equal(Array.from(r).length, 80);
    assert.equal(r, "💇".repeat(80));
  });
});

describe("accionesDelPanel: lo que hizo el asistente en el panel", () => {
  test("sin nada, vacío", () => {
    assert.deepEqual(N.accionesDelPanel({ reservas: 0, cancelaciones: 0, cambios: 0, altas: 0 }), []);
  });

  test("solo lo que pasó, en orden: reservas, cancelaciones, citas movidas, clientes nuevos", () => {
    assert.deepEqual(N.accionesDelPanel({ reservas: 3, cancelaciones: 0, cambios: 1, altas: 2 }), [
      { campo: "reservas", clave: "asistente.nReservas", n: 3 },
      { campo: "cambios", clave: "asistente.nCambios", n: 1 },
      { campo: "altas", clave: "asistente.nAltas", n: 2 },
    ]);
  });

  test("sus textos, de 1 y de varios, en español y en inglés", () => {
    const f = { reservas: 1, cancelaciones: 2, cambios: 1, altas: 1 };
    const textos = (dic) => N.accionesDelPanel(f).map((a) => cuenta(traductor(dic))(a.n, a.clave));
    assert.deepEqual(textos(es), ["1 reserva", "2 cancelaciones", "1 cita movida", "1 cliente nuevo"]);
    assert.deepEqual(textos(en), ["1 booking", "2 cancellations", "1 appointment moved", "1 new client"]);
    const varios = { reservas: 4, cancelaciones: 1, cambios: 3, altas: 5 };
    assert.deepEqual(
      N.accionesDelPanel(varios).map((a) => cuenta(traductor(es))(a.n, a.clave)),
      ["4 reservas", "1 cancelación", "3 citas movidas", "5 clientes nuevos"]
    );
  });
});

describe("clavePlan: el nombre del plan", () => {
  test("Free, Pro y Platino (Platinum en inglés)", () => {
    assert.deepEqual(["FREE", "PRO", "PLATINO"].map((p) => traductor(es)(N.clavePlan(p))), ["Free", "Pro", "Platino"]);
    assert.deepEqual(["FREE", "PRO", "PLATINO"].map((p) => traductor(en)(N.clavePlan(p))), ["Free", "Pro", "Platinum"]);
  });
});

describe("vacioDeNegocios: por qué la tabla no tiene filas", () => {
  test("con total mayor que 0, la página se quedó vacía", () => {
    assert.deepEqual(N.vacioDeNegocios({ q: "ana", total: 3 }, traductor(es)), {
      tipo: "pasada",
      titulo: "Esta página se ha quedado vacía",
      texto: "Ahora hay menos negocios y ya no llegan hasta esta página.",
    });
    assert.equal(N.vacioDeNegocios({ q: "", total: 3 }, traductor(en)).texto, "There are fewer businesses now, and they no longer reach this page.");
  });

  test("con búsqueda y total 0, nada se llama así (lo buscado, sin espacios)", () => {
    assert.deepEqual(N.vacioDeNegocios({ q: " ana ", total: 0 }, traductor(es)), {
      tipo: "busqueda",
      titulo: "Ningún negocio coincide",
      texto: "No hay resultados para «ana».",
    });
    assert.deepEqual(N.vacioDeNegocios({ q: "ana", total: 0 }, traductor(en)), {
      tipo: "busqueda",
      titulo: "No business matches",
      texto: "No results for “ana”.",
    });
  });

  test("sin búsqueda y total 0, aún no hay ninguno", () => {
    assert.deepEqual(N.vacioDeNegocios({ q: "  ", total: 0 }, traductor(es)), { tipo: "vacio", titulo: "Todavía no hay negocios." });
    assert.deepEqual(N.vacioDeNegocios({ q: "", total: 0 }, traductor(en)), { tipo: "vacio", titulo: "No businesses yet." });
  });
});

describe("El interruptor de cada fila", () => {
  /* El reloj de escrituras como en useUsoPorNegocio: avanza al empezar
     y al acabar cada PUT. La lista guarda la hora con la que salió. */
  const fila = { empresaId: 7, activo: true };

  test("al tocar se mueve en el acto y queda guardando, sin error", () => {
    const c = N.alTocar({}, 7, false);
    assert.equal(N.activoDe(fila, c, 0), false);
    assert.equal(N.guardandoDe(fila, c), true);
    assert.equal(N.errorDe(fila, c, 0), null);
    /* Mientras va el PUT, ninguna lista lo pisa, por nueva que sea */
    assert.equal(N.activoDe(fila, c, 99), false);
  });

  test("sin cambios, manda la lista; los cambios de otra fila no la tocan", () => {
    assert.equal(N.activoDe(fila, {}, 0), true);
    const otra = N.alTocar({}, 8, false);
    assert.equal(N.activoDe(fila, otra, 0), true);
    assert.equal(N.guardandoDe(fila, otra), false);
  });

  test("guardado: manda lo del servidor sobre las listas que salieron antes de acabar", () => {
    /* reloj 0 → 1 al empezar; 1 → 2 al acabar */
    const c = N.alGuardar(N.alTocar({}, 7, false), 7, false, 2);
    assert.equal(N.guardandoDe(fila, c), false);
    assert.equal(N.activoDe(fila, c, 0), false, "la lista de antes de tocar");
    assert.equal(N.activoDe(fila, c, 1), false, "una lista pedida mientras iba el PUT puede traer el valor de antes");
    /* Una lista pedida cuando ya había acabado trae lo guardado: manda ella */
    assert.equal(N.activoDe({ empresaId: 7, activo: false }, c, 2), false);
    assert.equal(N.activoDe({ empresaId: 7, activo: true }, c, 2), true, "si otro lo cambió después, se ve");
  });

  test("no se guardó: vuelve a lo de antes y dice por qué, hasta que llega una lista más nueva", () => {
    const c = N.alFallar(N.alTocar({}, 7, false), 7, true, 2, "Sin permiso");
    assert.equal(N.guardandoDe(fila, c), false);
    assert.equal(N.activoDe(fila, c, 1), true);
    assert.equal(N.errorDe(fila, c, 1), "Sin permiso");
    assert.equal(N.errorDe(fila, c, 2), null, "la lista nueva lo limpia");
  });

  test("volver a tocar tras un fallo quita el error", () => {
    const fallo = N.alFallar(N.alTocar({}, 7, false), 7, true, 2, "Sin permiso");
    const otraVez = N.alTocar(fallo, 7, false);
    assert.equal(N.errorDe(fila, otraVez, 1), null);
    assert.equal(N.activoDe(fila, otraVez, 1), false);
  });

  test("no cambia el objeto de antes (estado de React)", () => {
    const antes = Object.freeze({});
    const despues = N.alTocar(antes, 7, false);
    assert.notEqual(despues, antes);
    assert.deepEqual(antes, {});
  });
});
