/* ============================================================
   Pruebas de formulario.ts: el tope por negocio y día
   (topeNegocioDia) entra en el formulario con la misma regla que
   los demás números, y los interruptores no viajan con él.
     node --test "src/app/(panel)/asistente-bookmy/pruebas/"
     node --test "src/app/(panel)/asistente-bookmy/pruebas/formulario.test.mjs"
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const F = await import("../formulario.ts");

/** Una config como la del backend (GET admin/config) */
const config = (cambios = {}) => ({
  activo: true,
  activoNegocios: true,
  nombre: "Bookmy",
  saludo: "Hola, ¿qué reservamos?",
  sugerencias: ["Corte de pelo", "Manicura"],
  indicaciones: null,
  topeUsuarioDia: 40,
  topeDiario: 5000,
  topeNegocioDia: 300,
  diasRetencion: 90,
  modelo: null,
  proveedor: { nombre: "openai", modelo: "gpt-4.1-mini", claveConfigurada: true },
  updatedAt: "2026-12-22T09:00:00.000Z",
  ...cambios,
});

describe("LIMITES.topeNegocioDia: los del backend (ConfigAsistenteDto)", () => {
  test("de 1 a 10.000", () => {
    assert.deepEqual(F.LIMITES.topeNegocioDia, { min: 1, max: 10_000 });
  });
});

describe("aFormulario: el tope del negocio como texto", () => {
  test("el número del servidor, escrito", () => {
    assert.equal(F.aFormulario(config()).topeNegocioDia, "300");
  });

  test("un backend sin el asistente del negocio no lo manda: el campo sale vacío, no «undefined»", () => {
    const { topeNegocioDia: _, ...sinTope } = config();
    assert.equal(F.aFormulario(sinTope).topeNegocioDia, "");
    assert.equal(F.aFormulario(config({ topeNegocioDia: null })).topeNegocioDia, "");
  });
});

describe("validarFormulario: el tope del negocio es un entero de 1 a 10.000", () => {
  const con = (texto) => ({ ...F.aFormulario(config()), topeNegocioDia: texto });

  test("valen los extremos y los espacios a los lados", () => {
    for (const texto of ["1", "300", "10000", " 250 "]) assert.equal(F.validarFormulario(con(texto)).topeNegocioDia, undefined, texto);
  });

  test("vacío, 0, más de 10.000, decimales o negativos: marcado (nunca se arregla solo)", () => {
    for (const texto of ["", "   ", "0", "10001", "2.5", "-3", "1e3", "abc"]) assert.equal(F.validarFormulario(con(texto)).topeNegocioDia, true, texto);
  });

  test("con lo que manda el servidor no hay nada marcado", () => {
    assert.deepEqual(F.validarFormulario(F.aFormulario(config())), {});
  });
});

describe("mismoFormulario: cambiar solo el tope del negocio cuenta como cambio", () => {
  test("distinto si cambia; igual si no", () => {
    const a = F.aFormulario(config());
    assert.equal(F.mismoFormulario(a, { ...a }), true);
    assert.equal(F.mismoFormulario(a, { ...a, topeNegocioDia: "301" }), false);
  });
});

describe("aConfigDto: el cuerpo del PUT", () => {
  test("lleva el tope del negocio como número", () => {
    const dto = F.aConfigDto({ ...F.aFormulario(config()), topeNegocioDia: " 120 " });
    assert.equal(dto.topeNegocioDia, 120);
    assert.equal(dto.topeUsuarioDia, 40);
    assert.equal(dto.topeDiario, 5000);
  });

  test("no lleva los interruptores: se guardan aparte, al momento", () => {
    const dto = F.aConfigDto(F.aFormulario(config()));
    assert.equal("activo" in dto, false);
    assert.equal("activoNegocios" in dto, false);
  });

  test("con el tope del negocio vacío o fuera de rango no se manda nada", () => {
    assert.equal(F.aConfigDto({ ...F.aFormulario(config()), topeNegocioDia: "" }), null);
    assert.equal(F.aConfigDto({ ...F.aFormulario(config()), topeNegocioDia: "10001" }), null);
    const { topeNegocioDia: _, ...sinTope } = config();
    assert.equal(F.aConfigDto(F.aFormulario(sinTope)), null);
  });
});
