/* ============================================================
   Pruebas de control/uso.ts: las cifras de las dos tarjetas (app
   y panel), la barra de hoy frente al tope de la plataforma y el
   gasto estimado en dólares, en es y en.
     node --test "src/app/(panel)/asistente-bookmy/pruebas/"
     node --test "src/app/(panel)/asistente-bookmy/pruebas/uso.test.mjs"
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const U = await import("../control/uso.ts");
const { default: es } = await import("@/i18n/dictionaries/es");
const { default: en } = await import("@/i18n/dictionaries/en");

/* Como el t() del panel, con los diccionarios de verdad */
const traductor = (dic) => (clave, vars) =>
  clave
    .split(".")
    .reduce((o, k) => o?.[k], dic)
    .replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k]));

/* Intl separa la cifra y «US$» con un espacio que no parte línea */
const plano = (texto) => texto?.replace(/[\u00a0\u202f]/g, " ") ?? texto;

/** Un resumen como el de GET admin/resumen (los campos de siempre son de la app) */
const resumen = (cambios = {}) => ({
  periodoDias: 7,
  conversaciones: 12,
  usuarios: 9,
  reservas: 4,
  conversion: 33,
  extras: 1,
  tokens: { entrada: 1000, salida: 400 },
  errores: 2,
  usuariosConAsistenteActivo: 30,
  hoy: { mensajes: 50, tope: 100 },
  serie: [],
  negocio: {
    conversaciones: 5,
    mensajes: 40,
    mensajesHoy: 20,
    usuarios: 3,
    negociosConUso: 2,
    reservas: 6,
    cancelaciones: 1,
    cambios: 2,
    altas: 3,
    tokens: { entrada: 800, salida: 300 },
    errores: 0,
  },
  costeEstimado: { app: 0.42, negocio: 0.003, moneda: "USD" },
  ...cambios,
});

describe("cifrasDeHoy: la barra de hoy frente al tope de la plataforma", () => {
  test("normal hasta el 80 %; cerca del tope desde el 80 %; lleno al llegar", () => {
    assert.deepEqual(U.cifrasDeHoy(0, 100), { mensajes: 0, tope: 100, ancho: 0, nivel: "normal" });
    assert.equal(U.cifrasDeHoy(79, 100).nivel, "normal");
    assert.deepEqual(U.cifrasDeHoy(80, 100), { mensajes: 80, tope: 100, ancho: 80, nivel: "alto" });
    assert.deepEqual(U.cifrasDeHoy(100, 100), { mensajes: 100, tope: 100, ancho: 100, nivel: "lleno" });
  });

  test("por encima del tope la barra no pasa del 100 %; con tope 0, vacía y sin aviso", () => {
    assert.deepEqual(U.cifrasDeHoy(150, 100), { mensajes: 150, tope: 100, ancho: 100, nivel: "lleno" });
    assert.deepEqual(U.cifrasDeHoy(5, 0), { mensajes: 5, tope: 0, ancho: 0, nivel: "normal" });
  });
});

describe("cifrasDeUso: las dos tarjetas", () => {
  test("hoy suma la app y el panel: lo de la app es lo que queda", () => {
    const { app, negocio, hoy } = U.cifrasDeUso(resumen());
    assert.equal(app.mensajesHoy, 30);
    assert.equal(negocio.mensajesHoy, 20);
    assert.deepEqual(hoy, { mensajes: 50, tope: 100, ancho: 50, nivel: "normal" });
  });

  test("la app, con los campos de siempre y su gasto", () => {
    const { app } = U.cifrasDeUso(resumen());
    assert.deepEqual(app, {
      conversaciones: 12,
      usuarios: 9,
      mensajesHoy: 30,
      reservas: 4,
      tokensEntrada: 1000,
      tokensSalida: 400,
      errores: 2,
      gasto: 0.42,
      conversion: 33,
      extras: 1,
    });
  });

  test("el panel, con lo que hizo y su gasto", () => {
    const { negocio } = U.cifrasDeUso(resumen());
    assert.deepEqual(negocio, {
      conversaciones: 5,
      usuarios: 3,
      mensajesHoy: 20,
      reservas: 6,
      tokensEntrada: 800,
      tokensSalida: 300,
      errores: 0,
      gasto: 0.003,
      negocios: 2,
      cancelaciones: 1,
      cambios: 2,
      altas: 3,
    });
  });

  test("un backend de antes del asistente del negocio: el panel sin cifras y hoy es todo de la app", () => {
    const { negocio: _n, costeEstimado: _c, ...antiguo } = resumen();
    const { app, negocio } = U.cifrasDeUso(antiguo);
    assert.equal(negocio, null);
    assert.equal(app.mensajesHoy, 50);
    assert.equal(app.gasto, null);
  });

  test("sin estimación (modelo sin precio), el gasto es null; nunca sale negativo lo de hoy", () => {
    const r = resumen({ costeEstimado: { app: null, negocio: null, moneda: "USD" }, hoy: { mensajes: 10, tope: 100 } });
    const { app, negocio } = U.cifrasDeUso(r);
    assert.equal(app.gasto, null);
    assert.equal(negocio.gasto, null);
    assert.equal(app.mensajesHoy, 0, "10 de hoy, 20 del panel (llegaron entre dos lecturas): la app no baja de 0");
  });
});

describe("textoGasto: el gasto estimado en dólares", () => {
  const usdEs = U.formatoUsd("es");
  const usdEn = U.formatoUsd("en");

  test("sin estimación, null", () => {
    assert.equal(U.textoGasto(null, usdEs, traductor(es)), null);
    assert.equal(U.textoGasto(Number.NaN, usdEs, traductor(es)), null);
    assert.equal(U.textoGasto(Number.POSITIVE_INFINITY, usdEn, traductor(en)), null);
  });

  test("con dos decimales, en el formato de cada idioma", () => {
    assert.equal(plano(U.textoGasto(1.234, usdEs, traductor(es))), "1,23 US$");
    assert.equal(plano(U.textoGasto(1.234, usdEn, traductor(en))), "US$1.23");
    assert.equal(plano(U.textoGasto(12345.678, usdEs, traductor(es))), "12.345,68 US$");
    assert.equal(plano(U.textoGasto(1234.5, usdEn, traductor(en))), "US$1,234.50");
  });

  test("cero es cero; por debajo de un céntimo, «menos de 0,01» (no «0,00»)", () => {
    assert.equal(plano(U.textoGasto(0, usdEs, traductor(es))), "0,00 US$");
    assert.equal(plano(U.textoGasto(0.004, usdEs, traductor(es))), "menos de 0,01 US$");
    assert.equal(plano(U.textoGasto(0.004, usdEn, traductor(en))), "less than US$0.01");
    assert.equal(plano(U.textoGasto(0.01, usdEn, traductor(en))), "US$0.01");
  });
});
